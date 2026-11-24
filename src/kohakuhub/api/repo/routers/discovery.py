"""KohakuHub discovery API. Results and facets use the same visibility rules."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from peewee import JOIN, fn

from kohakuhub.api.repo.routers.info import _filter_repos_by_privacy
from kohakuhub.auth.dependencies import get_optional_user
from kohakuhub.db import DiscoveryFacet, DiscoveryIndex, Repository, User
from kohakuhub.domain.discovery import MAX_SIZE, REPO_TYPES

router = APIRouter()
PAGE_SIZE = 24
FacetValues = Annotated[list[str] | None, Query(max_length=32)]
SizeBound = Annotated[int | None, Query(ge=0, le=MAX_SIZE)]


def _facet_repositories(dimension, options):
    return DiscoveryFacet.select(DiscoveryFacet.repository).where(
        (DiscoveryFacet.dimension == dimension) & DiscoveryFacet.value.in_(options)
    )


@router.get("/discovery/{kind}")
async def discover(
    kind: Literal["models", "datasets"],
    response: Response,
    user: User | None = Depends(get_optional_user),
    search: Annotated[str, Query(max_length=200)] = "",
    sort: Literal["updated", "created", "downloads", "likes"] = "updated",
    page: Annotated[int, Query(ge=1, le=1000000)] = 1,
    task: FacetValues = None,
    library: FacetValues = None,
    modality: FacetValues = None,
    format: FacetValues = None,
    language: FacetValues = None,
    license: FacetValues = None,
    min_size: SizeBound = None,
    max_size: SizeBound = None,
):
    if min_size is not None and max_size is not None and min_size > max_size:
        raise HTTPException(422, "Invalid size range")
    repo_type = kind[:-1]
    dimensions = REPO_TYPES[repo_type]
    filters = {
        key: list(dict.fromkeys(value.strip().lower() for value in options))
        for key, options in {
            "task": task,
            "library": library,
            "modality": modality,
            "format": format,
            "language": language,
            "license": license,
        }.items()
        if options
    }
    if any(
        key not in dimensions or any(not 0 < len(value) <= 96 for value in options)
        for key, options in filters.items()
    ):
        raise HTTPException(422, "Invalid discovery filter")

    # No shared cache may expose a member's private options or result count.
    response.headers["Cache-Control"] = "private, no-store"
    base = _filter_repos_by_privacy(
        Repository.select().where(Repository.repo_type == repo_type), user
    ).join(
        DiscoveryIndex,
        JOIN.LEFT_OUTER,
        on=(Repository.id == DiscoveryIndex.repository) & DiscoveryIndex.ready,
    )
    if search.strip():
        base = base.where(fn.LOWER(Repository.full_id).contains(search.strip().lower()))

    conditions = {
        key: DiscoveryIndex.repository.in_(_facet_repositories(key, options))
        for key, options in filters.items()
    }
    size_conditions = []
    if min_size is not None:
        size_conditions.append(DiscoveryIndex.size >= min_size)
    if max_size is not None:
        size_conditions.append(DiscoveryIndex.size <= max_size)

    matches = base.where(*conditions.values(), *size_conditions)
    total = matches.count()
    page = min(page, max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE))
    sort_column = {
        "updated": fn.COALESCE(DiscoveryIndex.modified_at, Repository.created_at),
        "created": Repository.created_at,
        "downloads": Repository.downloads,
        "likes": Repository.likes_count,
    }[sort]

    repos = list(
        matches.select(
            Repository.id,
            Repository.full_id,
            Repository.private,
            Repository.created_at,
            Repository.downloads,
            Repository.likes_count,
            DiscoveryIndex.modified_at.alias("modified_at"),
            DiscoveryIndex.size.alias("size"),
            DiscoveryIndex.dataset_config.alias("dataset_config"),
        )
        .order_by(sort_column.desc(), Repository.id.asc())
        .paginate(page, PAGE_SIZE)
        .dicts()
    )
    by_repo = {}
    if repos:
        for facet in (
            DiscoveryFacet.select()
            .join(DiscoveryIndex)
            .where(
                DiscoveryFacet.repository.in_([repo["id"] for repo in repos])
                & DiscoveryIndex.ready
            )
            .order_by(DiscoveryFacet.value)
        ):
            by_repo.setdefault(facet.repository_id, {}).setdefault(
                facet.dimension, []
            ).append(facet.value)
    items = [
        {
            "id": repo["full_id"],
            "private": repo["private"],
            "updated_at": repo["modified_at"] or repo["created_at"],
            "downloads": repo["downloads"],
            "likes": repo["likes_count"],
            "size": repo["size"],
            "dataset_config": repo["dataset_config"],
            "metadata": by_repo.get(repo["id"], {}),
        }
        for repo in repos
    ]

    facets = {}
    for dimension in dimensions:
        available = (
            base.select(Repository.id)
            .where(
                *[
                    condition
                    for key, condition in conditions.items()
                    if key != dimension
                ],
                *size_conditions,
            )
            .where(DiscoveryIndex.repository.is_null(False))
        )
        count = fn.COUNT(DiscoveryFacet.repository)
        rows = (
            DiscoveryFacet.select(DiscoveryFacet.value, count.alias("count"))
            .where(
                (DiscoveryFacet.dimension == dimension)
                & DiscoveryFacet.repository.in_(available)
            )
            .group_by(DiscoveryFacet.value)
            .order_by(count.desc(), DiscoveryFacet.value)
        )
        options = {row["value"]: row["count"] for row in rows.dicts()}
        for value in filters.get(dimension, []):
            options.setdefault(value, 0)
        facets[dimension] = [
            {"value": value, "count": hits} for value, hits in options.items()
        ]

    minimum, maximum = (
        base.where(*conditions.values())
        .select(fn.MIN(DiscoveryIndex.size), fn.MAX(DiscoveryIndex.size))
        .tuples()
        .get()
    )
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": PAGE_SIZE,
        "facets": facets,
        "size_range": {"min": minimum, "max": maximum} if minimum is not None else None,
    }
