"""提交输入的完整校验；不得在校验过程中写入存储。"""

import base64
import hashlib
import json
import re
from dataclasses import dataclass


class InvalidCommit(ValueError):
    pass


def git_blob_id(content: bytes) -> str:
    return hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()


def validate_path(path):
    if (
        not isinstance(path, str)
        or not path
        or path.startswith("/")
        or "\\" in path
        or any(ord(c) < 32 for c in path)
    ):
        raise InvalidCommit("Invalid repository file path")
    if any(part in {"", ".", ".."} for part in path.rstrip("/").split("/")):
        raise InvalidCommit("Invalid repository file path")
    if path.split("/")[0] == ".git":
        raise InvalidCommit("Reserved repository path")
    return path.rstrip("/")


@dataclass(frozen=True)
class CommitRequest:
    header: dict
    operations: list[dict]


def parse_commit(raw: bytes) -> CommitRequest:
    try:
        rows = [
            json.loads(line)
            for line in raw.decode("utf-8").splitlines()
            if line.strip()
        ]
    except (UnicodeError, ValueError) as exc:
        raise InvalidCommit("Invalid NDJSON commit") from exc
    if not rows or not isinstance(rows[0], dict) or rows[0].get("key") != "header":
        raise InvalidCommit("Commit header must be first")
    header = rows[0].get("value")
    if (
        not isinstance(header, dict)
        or not isinstance(header.get("summary"), str)
        or not header["summary"].strip()
    ):
        raise InvalidCommit("Commit summary is required")
    if header.get("parentCommit") is not None and not re.fullmatch(
        r"[0-9a-fA-F]{5,64}", str(header["parentCommit"])
    ):
        raise InvalidCommit("Invalid parentCommit")
    if not isinstance(header.get("description", ""), str):
        raise InvalidCommit("Invalid commit description")
    operations = []
    for row in rows[1:]:
        if not isinstance(row, dict) or row.get("key") not in {
            "file",
            "lfsFile",
            "deletedFile",
            "deletedFolder",
            "copyFile",
        }:
            raise InvalidCommit("Unknown commit operation")
        value = row.get("value")
        if not isinstance(value, dict):
            raise InvalidCommit("Invalid operation value")
        value = dict(value)
        value["path"] = validate_path(value.get("path"))
        key = row["key"]
        if key == "file":
            content = value.get("content")
            if not isinstance(content, str):
                raise InvalidCommit("File content must be a string")
            try:
                if value.get("encoding") == "base64":
                    value["bytes"] = base64.b64decode(content, validate=True)
                elif value.get("encoding") == "utf-8":
                    value["bytes"] = content.encode("utf-8")
                else:
                    raise InvalidCommit("File encoding must be utf-8 or base64")
            except (ValueError, UnicodeError) as exc:
                raise InvalidCommit("Invalid file encoding") from exc
        elif key == "lfsFile":
            size = value.get("size")
            if (
                not re.fullmatch(r"[a-f0-9]{64}", str(value.get("oid", "")))
                or ("size" in value and (type(size) is not int or size < 0))
                or value.get("algo", "sha256") != "sha256"
            ):
                raise InvalidCommit("Invalid LFS operation")
        elif key == "copyFile":
            value["srcPath"] = validate_path(value.get("srcPath"))
        operations.append({"key": key, "value": value})
    return CommitRequest(header, operations)
