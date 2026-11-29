"""HTTP 错误的协议适配；HF 消费者从顶层 error 读取错误文本。"""

from fastapi import Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


async def serialize_http_error(request: Request, exc: HTTPException):
    # Existing authentication/admin views consume FastAPI's native detail shape.
    if request.url.path.startswith(("/api/auth/", "/admin/")):
        return await http_exception_handler(request, exc)
    detail = exc.detail
    message = detail.get("error") if isinstance(detail, dict) else detail
    if not isinstance(message, str):
        message = "Request failed"
    return JSONResponse(
        {"error": message}, status_code=exc.status_code, headers=exc.headers
    )
