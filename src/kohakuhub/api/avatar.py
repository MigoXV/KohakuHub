"""Avatar management API endpoints."""

from kohakuhub.domain.identity import is_admin as role_is_admin

import io
from datetime import datetime, timezone
from html import escape

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from PIL import Image

from kohakuhub.constants import ERROR_ORG_NOT_FOUND, ERROR_USER_NOT_FOUND
from kohakuhub.db import User
from kohakuhub.db_operations import (
    get_organization,
    get_user_by_username,
    get_user_organization,
    update_organization,
    update_user,
)
from kohakuhub.logger import get_logger
from kohakuhub.auth.dependencies import get_current_user, get_optional_user
from kohakuhub.api.fallback import with_user_fallback

logger = get_logger("AVATAR")

router = APIRouter()

# Avatar configuration
AVATAR_SIZE = 1024  # Output size (1024x1024)
AVATAR_MAX_INPUT_SIZE = 10 * 1000 * 1000  # 10MB max input
AVATAR_JPEG_QUALITY = 95
ALLOWED_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]


def avatar_response(account: User) -> Response:
    if account.avatar:
        headers = {
            "Cache-Control": "public, max-age=86400",
            "X-Avatar-Source": "custom",
        }
        if account.avatar_updated_at:
            headers["Last-Modified"] = account.avatar_updated_at.strftime(
                "%a, %d %b %Y %H:%M:%S GMT"
            )
        return Response(account.avatar, media_type="image/jpeg", headers=headers)

    initial = escape((account.username[:1] or "?").upper())
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<style>
circle{{fill:#eeece5}}text{{fill:#252a2a}}
@media(prefers-color-scheme:dark){{circle{{fill:#151e27}}text{{fill:#e7eef4}}}}
</style>
<circle cx="32" cy="32" r="32"/>
<text x="32" y="33" dominant-baseline="central" text-anchor="middle"
 font-family="system-ui,sans-serif" font-size="32">{initial}</text>
</svg>"""
    return Response(
        svg,
        media_type="image/svg+xml",
        headers={
            "Cache-Control": "public, no-cache",
            "X-Avatar-Source": "default",
        },
    )


def process_avatar_image(image_bytes: bytes) -> bytes:
    """Process uploaded image: resize down (if needed), center crop to square, save as JPEG.

    Workflow:
    1. Resize down to shorter edge = 1024 if > 1024 (or keep original if smaller)
    2. Center crop to square
    3. Save as JPEG

    Args:
        image_bytes: Raw image bytes

    Returns:
        Processed JPEG bytes (up to 1024x1024)

    Raises:
        HTTPException: If image processing fails
    """
    try:
        # Open image
        img = Image.open(io.BytesIO(image_bytes))

        # Convert to RGB if necessary (handles RGBA, P, etc.)
        if img.mode != "RGB":
            # Create white background for transparency
            background = Image.new("RGB", img.size, (255, 255, 255))
            if img.mode == "RGBA" or img.mode == "P":
                background.paste(
                    img, mask=img.split()[-1] if img.mode == "RGBA" else None
                )
            else:
                background.paste(img)
            img = background

        # Step 1: Resize down if shorter edge > 1024 (preserve aspect ratio)
        orig_width, orig_height = img.size
        shorter_edge = min(orig_width, orig_height)

        if shorter_edge > AVATAR_SIZE:
            # Need to resize down so shorter edge = 1024
            if orig_width < orig_height:
                # Width is shorter edge
                new_width = AVATAR_SIZE
                new_height = int((orig_height / orig_width) * AVATAR_SIZE)
            else:
                # Height is shorter edge
                new_height = AVATAR_SIZE
                new_width = int((orig_width / orig_height) * AVATAR_SIZE)

            img = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
            logger.debug(
                f"Resized from {orig_width}x{orig_height} to {new_width}x{new_height} (shorter edge = {AVATAR_SIZE})"
            )
        else:
            logger.debug(
                f"Kept original size {orig_width}x{orig_height} (shorter edge {shorter_edge} <= {AVATAR_SIZE})"
            )

        # Step 2: Center crop to square
        width, height = img.size  # Get current size after potential resize
        if width > height:
            # Landscape: crop width to match height
            left = (width - height) // 2
            img = img.crop((left, 0, left + height, height))
            logger.debug(f"Center cropped landscape to {height}x{height}")
        elif height > width:
            # Portrait: crop height to match width
            top = (height - width) // 2
            img = img.crop((0, top, width, top + width))
            logger.debug(f"Center cropped portrait to {width}x{width}")
        # else: already square, no crop needed

        # Final size should be square, max 1024x1024
        final_width, final_height = img.size
        logger.info(
            f"Final avatar size: {final_width}x{final_height} (original was {orig_width}x{orig_height})"
        )

        # Step 3: Save as JPEG with specified quality
        output = io.BytesIO()
        img.save(output, format="JPEG", quality=AVATAR_JPEG_QUALITY, optimize=True)
        output.seek(0)

        return output.read()

    except Exception as e:
        logger.error(f"Failed to process avatar image: {e}")
        raise HTTPException(
            400, detail="Failed to process image. Ensure it's a valid image file."
        )


# ===== User Avatar Endpoints =====


@router.post("/users/{username}/avatar")
async def upload_user_avatar(
    username: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    """Upload avatar for a user.

    Args:
        username: Username
        file: Image file (JPEG/PNG/WebP/GIF)
        user: Current authenticated user

    Returns:
        Success message

    Raises:
        HTTPException: If not authorized or invalid image
    """
    # Check authorization (user themselves or admin can upload)
    target_user = get_user_by_username(username)
    if not target_user:
        raise HTTPException(404, detail=ERROR_USER_NOT_FOUND)

    # Only user themselves can upload (we'll add admin check later if needed)
    if user.id != target_user.id:
        raise HTTPException(403, detail="Not authorized to update this user's avatar")

    # Validate content type
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            400,
            detail=f"Invalid image type. Allowed: JPEG, PNG, WebP, GIF",
        )

    # Read file
    content = await file.read()

    # Validate size
    if len(content) > AVATAR_MAX_INPUT_SIZE:
        raise HTTPException(
            400,
            detail=f"Image too large. Maximum: {AVATAR_MAX_INPUT_SIZE // 1000 // 1000}MB",
        )

    # Process image (resize, crop, convert to JPEG)
    try:
        processed_jpeg = process_avatar_image(content)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Unexpected error processing avatar", e)
        raise HTTPException(500, detail="Failed to process avatar")

    # Update user avatar
    update_user(
        target_user, avatar=processed_jpeg, avatar_updated_at=datetime.now(timezone.utc)
    )

    logger.success(
        f"Avatar uploaded for user: {username} (size={len(processed_jpeg)} bytes)"
    )

    return {
        "success": True,
        "message": "Avatar uploaded successfully",
        "size_bytes": len(processed_jpeg),
    }


@router.get("/users/{username}/avatar")
@router.head("/users/{username}/avatar", include_in_schema=False)
@with_user_fallback("avatar")
async def get_user_avatar(
    username: str,
    request: Request,
    fallback: bool = True,
    _user: User | None = Depends(get_optional_user),
):
    """Get user avatar image.

    Args:
        username: Username
        request: FastAPI request object
        fallback: Enable fallback to external sources
        _user: Optional authenticated user (for logging)

    Returns:
        A custom JPEG or the account's default SVG avatar.

    Raises:
        HTTPException: If the user does not exist.
    """
    user = get_user_by_username(username)
    if not user:
        raise HTTPException(404, detail=ERROR_USER_NOT_FOUND)

    return avatar_response(user)


@router.delete("/users/{username}/avatar")
async def delete_user_avatar(
    username: str,
    user: User = Depends(get_current_user),
):
    """Delete user avatar.

    Args:
        username: Username
        user: Current authenticated user

    Returns:
        Success message
    """
    target_user = get_user_by_username(username)
    if not target_user:
        raise HTTPException(404, detail=ERROR_USER_NOT_FOUND)

    if user.id != target_user.id:
        raise HTTPException(403, detail="Not authorized to delete this user's avatar")

    if not target_user.avatar:
        raise HTTPException(404, detail="No avatar to delete")

    update_user(target_user, avatar=None, avatar_updated_at=None)

    logger.success(f"Avatar deleted for user: {username}")

    return {"success": True, "message": "Avatar deleted successfully"}


# ===== Organization Avatar Endpoints =====


@router.post("/organizations/{org_name}/avatar")
async def upload_org_avatar(
    org_name: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    """Upload avatar for an organization.

    Args:
        org_name: Organization name
        file: Image file (JPEG/PNG/WebP/GIF)
        user: Current authenticated user

    Returns:
        Success message

    Raises:
        HTTPException: If not authorized or invalid image
    """
    org = get_organization(org_name)
    if not org:
        raise HTTPException(404, detail=ERROR_ORG_NOT_FOUND)

    # Check if user is admin of the organization
    user_org = get_user_organization(user, org)
    if not user_org or not role_is_admin(user_org.role):
        raise HTTPException(403, detail="Not authorized to update organization avatar")

    # Validate content type
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            400,
            detail=f"Invalid image type. Allowed: JPEG, PNG, WebP, GIF",
        )

    # Read file
    content = await file.read()

    # Validate size
    if len(content) > AVATAR_MAX_INPUT_SIZE:
        raise HTTPException(
            400,
            detail=f"Image too large. Maximum: {AVATAR_MAX_INPUT_SIZE // 1000 // 1000}MB",
        )

    # Process image
    try:
        processed_jpeg = process_avatar_image(content)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Unexpected error processing avatar", e)
        raise HTTPException(500, detail="Failed to process avatar")

    # Update organization avatar
    update_organization(
        org, avatar=processed_jpeg, avatar_updated_at=datetime.now(timezone.utc)
    )

    logger.success(
        f"Avatar uploaded for org: {org_name} (size={len(processed_jpeg)} bytes)"
    )

    return {
        "success": True,
        "message": "Avatar uploaded successfully",
        "size_bytes": len(processed_jpeg),
    }


@router.get("/organizations/{org_name}/avatar")
@router.head("/organizations/{org_name}/avatar", include_in_schema=False)
@with_user_fallback("avatar")
async def get_org_avatar(
    org_name: str,
    request: Request,
    fallback: bool = True,
    _user: User | None = Depends(get_optional_user),
):
    """Get organization avatar image.

    Args:
        org_name: Organization name
        request: FastAPI request object
        fallback: Enable fallback to external sources
        _user: Optional authenticated user (for logging)

    Returns:
        A custom JPEG or the organization's default SVG avatar.

    Raises:
        HTTPException: If the organization does not exist.
    """
    org = get_organization(org_name)
    if not org:
        raise HTTPException(404, detail=ERROR_ORG_NOT_FOUND)

    return avatar_response(org)


@router.delete("/organizations/{org_name}/avatar")
async def delete_org_avatar(
    org_name: str,
    user: User = Depends(get_current_user),
):
    """Delete organization avatar.

    Args:
        org_name: Organization name
        user: Current authenticated user

    Returns:
        Success message
    """
    org = get_organization(org_name)
    if not org:
        raise HTTPException(404, detail=ERROR_ORG_NOT_FOUND)

    user_org = get_user_organization(user, org)
    if not user_org or not role_is_admin(user_org.role):
        raise HTTPException(403, detail="Not authorized to delete organization avatar")

    if not org.avatar:
        raise HTTPException(404, detail="No avatar to delete")

    update_organization(org, avatar=None, avatar_updated_at=None)

    logger.success(f"Avatar deleted for org: {org_name}")

    return {"success": True, "message": "Avatar deleted successfully"}
