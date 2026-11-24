FROM node:24-bookworm-slim AS web-build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
COPY src/web/package.json src/web/pnpm-lock.yaml src/web/pnpm-workspace.yaml ./src/web/
RUN pnpm --dir src/web install --frozen-lockfile
COPY src/web ./src/web
COPY docs ./docs
COPY CONTRIBUTING.md LICENSING.md ./
RUN pnpm --dir src/web run build

FROM python:3.10-slim-bookworm
ARG PYPI_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    POETRY_VIRTUALENVS_IN_PROJECT=true \
    POETRY_NO_INTERACTION=1
WORKDIR /app
RUN pip install --no-cache-dir --index-url "$PYPI_INDEX_URL" poetry==2.2.1
COPY pyproject.toml poetry.lock poetry.toml README.md ./
RUN poetry install --only main --no-root
COPY src/kohakuhub ./src/kohakuhub
COPY src/commands ./src/commands
COPY scripts ./scripts
COPY docker/startup.py ./startup.py
COPY --from=web-build /app/src/web/dist ./src/web/dist
RUN poetry install --only-root
EXPOSE 48888
CMD ["poetry", "run", "python", "/app/startup.py"]
