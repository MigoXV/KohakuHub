"""ASGI 入口，复用既有业务服务和生命周期。"""

from kohakuhub.main import app

__all__ = ["app"]
