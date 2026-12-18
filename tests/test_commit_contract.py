import json
import pytest
from kohakuhub.domain.commits import parse_commit, InvalidCommit


def payload(operation):
    return (
        json.dumps({"key": "header", "value": {"summary": "test"}})
        + "\n"
        + json.dumps(operation)
    ).encode()


@pytest.mark.parametrize(
    "encoding,content",
    [("base64-garbage", "YQ=="), ("base64", "!not-valid!"), ("utf-16", "text")],
)
def test_invalid_encoding_is_rejected_before_mutation(encoding, content):
    with pytest.raises(InvalidCommit):
        parse_commit(
            payload(
                {
                    "key": "file",
                    "value": {
                        "path": "file.txt",
                        "encoding": encoding,
                        "content": content,
                    },
                }
            )
        )


@pytest.mark.parametrize(
    "path",
    ["/absolute", "../escape", "x/../escape", "x\\escape", ".git/config", "x\x00bad"],
)
def test_invalid_paths(path):
    with pytest.raises(InvalidCommit):
        parse_commit(
            payload(
                {
                    "key": "file",
                    "value": {"path": path, "encoding": "utf-8", "content": "test"},
                }
            )
        )


def test_utf8_and_unknown_operation():
    parsed = parse_commit(
        payload(
            {
                "key": "file",
                "value": {"path": "说明.txt", "encoding": "utf-8", "content": "文本"},
            }
        )
    )
    assert parsed.operations[0]["value"]["bytes"] == "文本".encode()
    with pytest.raises(InvalidCommit):
        parse_commit(payload({"key": "unknown", "value": {"path": "file"}}))


async def test_internal_staging_revision_is_never_public():
    from kohakuhub.utils.lakefs import resolve_revision

    with pytest.raises(ValueError, match="Internal staging"):
        await resolve_revision(None, "repo", "hf-txn-" + "a" * 32)


def test_optional_graph_links_preserve_unknown_root_and_merge():
    from kohakuhub.api.commit.routers.history import _to_hf_commit_response

    commit = {"id": "1" * 40, "message": "Merge", "parents": ["2" * 40, "3" * 40]}
    assert "parents" not in _to_hf_commit_response(commit, False)
    expanded = _to_hf_commit_response(commit, True, include_parents=True)
    assert expanded["parents"] == commit["parents"]
    assert "formatted" in expanded
    commit["parents"] = []
    assert _to_hf_commit_response(commit, False, include_parents=True)["parents"] == []
    del commit["parents"]
    assert "parents" not in _to_hf_commit_response(commit, False, include_parents=True)
