"""站内合集。访问控制同时作用于合集和每个引用的资源。"""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from peewee import SqliteDatabase, fn
from pydantic import BaseModel, Field, field_validator

from kohakuhub.application.discovery import repository_cards, with_discovery_index
from kohakuhub.auth.dependencies import get_current_user, get_optional_user
from kohakuhub.auth.permissions import check_namespace_permission
from kohakuhub.config import cfg
from kohakuhub.db import (
    Bucket,
    Collection,
    CollectionItem,
    Repository,
    User,
    UserOrganization,
    db,
)
from kohakuhub.domain.identity import may_read_private, may_write_repository


def no_store(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(
    prefix="/collections", tags=["collections"], dependencies=[Depends(no_store)]
)


class Changes(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=120)
    description: str | None = Field(None, max_length=2000)
    private: bool | None = None

    @field_validator("title")
    @classmethod
    def require_title(cls, value):
        if value is not None and not value.strip():
            raise ValueError("请输入合集名称")
        return value.strip() if value is not None else None


class Create(Changes):
    title: str = Field(min_length=1, max_length=120)
    namespace: str | None = Field(None, max_length=255)


class Resource(BaseModel):
    type: Literal["model", "dataset", "space", "bucket"]
    id: str = Field(min_length=3, max_length=512, pattern=r"^[^/]+/[^/]+$")


class Add(BaseModel):
    item: Resource
    note: str = Field("", max_length=2000)


class ItemChanges(BaseModel):
    position: int | None = Field(None, ge=0)
    note: str | None = Field(None, max_length=2000)


def access(user):
    roles = {}
    if user:
        roles = {
            m.organization_id: m.role
            for m in UserOrganization.select().where(UserOrganization.user == user)
        }
    return user.id if user else None, roles


def can_read(row, who):
    uid, roles = who
    return (
        not row.private
        or row.owner_id == uid
        or may_read_private(roles.get(row.owner_id))
    )


def can_write(row, who):
    uid, roles = who
    return bool(
        uid
        and (
            row.owner_id == uid
            or may_write_repository(
                roles.get(row.owner_id), created_by_actor=row.created_by_id == uid
            )
        )
    )


def transaction():
    return db.atomic("IMMEDIATE") if isinstance(db, SqliteDatabase) else db.atomic()


def lookup(namespace, key, who, *, write=False):
    q = (
        Collection.select(Collection, User)
        .join(User, on=(Collection.owner == User.id))
        .where(Collection.key == key, User.username == namespace)
    )
    if write and not isinstance(db, SqliteDatabase):
        q = q.for_update()
    row = q.get_or_none()
    if not row or not can_read(row, who):
        raise HTTPException(404, "合集不存在或无权查看")
    if write and not can_write(row, who):
        raise HTTPException(403, "无权修改这个合集")
    return row


def visible_items(row, who):
    from peewee import JOIN

    items = (
        CollectionItem.select(CollectionItem, Repository, Bucket)
        .join(Repository, JOIN.LEFT_OUTER)
        .switch(CollectionItem)
        .join(Bucket, JOIN.LEFT_OUTER)
        .where(CollectionItem.collection == row)
        .order_by(CollectionItem.position, CollectionItem.id)
    )
    result = []
    for item in items:
        target = item.repository if item.repository_id else item.bucket
        if target and (not item.bucket_id or cfg.xet.enabled) and can_read(target, who):
            result.append((item, target))
    return result


def wire(row, who, *, listing=False, include_cards=False):
    visible = visible_items(row, who)
    cards = {}
    if include_cards:
        ids = [item.repository_id for item, _ in visible if item.repository_id]
        if ids:
            query = with_discovery_index(
                Repository.select().where(Repository.id.in_(ids))
            )
            cards = repository_cards(query)
    items = [
        {
            "_id": str(item.id),
            "id": target.full_id,
            "type": target.repo_type,
            "position": i,
            "note": {"text": item.note} if item.note else None,
            **(
                {
                    "resource": cards.get(item.repository_id)
                    or {"id": target.full_id, "private": target.private}
                }
                if include_cards
                else {}
            ),
        }
        for i, (item, target) in enumerate(visible)
    ]
    updated = row.updated_at
    if isinstance(updated, str):
        updated = datetime.fromisoformat(updated)
    return {
        "slug": f"{row.owner.username}/{row.key}",
        "title": row.title,
        "owner": row.owner.username,
        "private": row.private,
        "description": row.description,
        "lastUpdated": updated.strftime("%Y-%m-%dT%H:%M:%S.%fZ"),
        "items": items,
        "itemCount": len(items),
        "canWrite": can_write(row, who),
        "theme": "blue",
        "upvotes": 0,
        **({} if listing else {"position": 0}),
    }


def touch(row):
    row.updated_at = datetime.now(timezone.utc)
    row.save()


@router.get("")
def directory(
    request: Request,
    response: Response,
    owner: str | None = None,
    q: str = Query("", max_length=120),
    writable: bool = False,
    limit: int = Query(32, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user=Depends(get_optional_user),
):
    uid, roles = who = access(user)
    readable = [key for key, role in roles.items() if may_read_private(role)]
    if uid:
        readable.append(uid)
    query = (
        Collection.select(Collection, User)
        .join(User, on=(Collection.owner == User.id))
        .where((Collection.private == False) | Collection.owner.in_(readable))
    )
    if owner:
        query = query.where(User.username == owner)
    if q:
        query = query.where(Collection.title.contains(q) | User.username.contains(q))
    if writable:
        editors = [key for key, role in roles.items() if may_write_repository(role)]
        contributors = [
            key
            for key, role in roles.items()
            if may_write_repository(role, created_by_actor=True)
        ]
        query = query.where(
            (Collection.owner == uid)
            | Collection.owner.in_(editors)
            | ((Collection.created_by == uid) & Collection.owner.in_(contributors))
        )
    batch = list(
        query.order_by(Collection.updated_at.desc(), Collection.id.desc())
        .offset(offset)
        .limit(limit + 1)
    )
    if len(batch) > limit:
        response.headers["Link"] = (
            f'<{request.url.include_query_params(offset=offset + limit)}>; rel="next"'
        )
    return [wire(row, who, listing=True) for row in batch[:limit]]


@router.post("")
def create(body: Create, user=Depends(get_current_user)):
    namespace = body.namespace or user.username
    check_namespace_permission(namespace, user)
    owner = User.get(User.username == namespace)
    row = Collection.create(
        owner=owner,
        created_by=user,
        title=body.title,
        description=body.description or "",
        private=bool(body.private),
    )
    return wire(row, access(user))


@router.get("/{namespace}/{key}")
def detail(namespace: str, key: str, user=Depends(get_optional_user)):
    who = access(user)
    return wire(lookup(namespace, key, who), who, include_cards=True)


@router.patch("/{namespace}/{key}")
def edit(namespace: str, key: str, body: Changes, user=Depends(get_current_user)):
    who = access(user)
    with transaction():
        row = lookup(namespace, key, who, write=True)
        for field, value in body.model_dump(exclude_none=True).items():
            setattr(row, field, value)
        touch(row)
        return {"data": wire(row, who)}


@router.delete("/{namespace}/{key}")
def remove(namespace: str, key: str, user=Depends(get_current_user)):
    with transaction():
        lookup(namespace, key, access(user), write=True).delete_instance()
    return {"ok": True}


@router.post("/{namespace}/{key}/items")
def add(namespace: str, key: str, body: Add, user=Depends(get_current_user)):
    who = access(user)
    with transaction():
        row = lookup(namespace, key, who, write=True)
        if body.item.type == "bucket":
            ns, name = body.item.id.split("/")
            target = (
                Bucket.get_or_none(Bucket.namespace == ns, Bucket.name == name)
                if cfg.xet.enabled
                else None
            )
            ref = CollectionItem.bucket
        else:
            target = Repository.get_or_none(
                Repository.full_id == body.item.id,
                Repository.repo_type == body.item.type,
            )
            ref = CollectionItem.repository
        if not target or not can_read(target, who):
            raise HTTPException(404, "资源不存在或无权查看")
        items = CollectionItem.select().where(CollectionItem.collection == row)
        if items.where(ref == target).exists():
            raise HTTPException(409, "这个资源已在合集中")
        pos = items.select(fn.MAX(CollectionItem.position)).scalar()
        CollectionItem.create(
            collection=row,
            position=0 if pos is None else pos + 1,
            note=body.note,
            **{ref.name: target},
        )
        touch(row)
        return wire(row, who)


def selected_item(row, who, item_id):
    items = [item for item, target in visible_items(row, who)]
    item = next((item for item in items if item.id == item_id), None)
    if not item:
        raise HTTPException(404, "条目不存在或无权查看")
    return items, item


@router.patch("/{namespace}/{key}/items/{item_id}")
def update_item(
    namespace: str,
    key: str,
    item_id: int,
    body: ItemChanges,
    user=Depends(get_current_user),
):
    who = access(user)
    with transaction():
        row = lookup(namespace, key, who, write=True)
        visible, item = selected_item(row, who, item_id)
        if body.position is not None:
            positions = [entry.position for entry in visible]
            visible.remove(item)
            visible.insert(min(body.position, len(visible)), item)
            for entry, position in zip(visible, positions):
                if entry.position != position:
                    entry.position = position
                    entry.save(only=[CollectionItem.position])
        if body.note is not None:
            item.note = body.note
            item.save(only=[CollectionItem.note])
        touch(row)
        return wire(row, who)


@router.delete("/{namespace}/{key}/items/{item_id}")
def delete_item(namespace: str, key: str, item_id: int, user=Depends(get_current_user)):
    who = access(user)
    with transaction():
        row = lookup(namespace, key, who, write=True)
        _, item = selected_item(row, who, item_id)
        item.delete_instance()
        touch(row)
        return wire(row, who)
