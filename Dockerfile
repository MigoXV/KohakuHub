FROM python:3.10-slim-bookworm
ARG PYPI_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    POETRY_VIRTUALENVS_IN_PROJECT=true \
    POETRY_NO_INTERACTION=1
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && ffmpeg -hide_banner -encoders | grep -q libopus \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --index-url "$PYPI_INDEX_URL" poetry==2.2.1
COPY pyproject.toml poetry.lock poetry.toml README.md ./
RUN poetry install --only main --no-root
COPY src/kohakuhub ./src/kohakuhub
COPY scripts ./scripts
COPY docker/startup.py ./startup.py
RUN poetry install --only-root
EXPOSE 48888
CMD ["poetry", "run", "python", "/app/startup.py"]
