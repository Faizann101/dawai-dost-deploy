# Dawai Dost on a Hugging Face Space (Docker). One container: Flask API + the built website.
# Secrets (set by tools/deploy_space.py, never in this repo): GEMINI_API_KEY, ADAPTION_API_KEY.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npx vite build

FROM python:3.12-slim
RUN useradd -m -u 1000 user
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=user backend ./backend
COPY --chown=user run_api.py ./
COPY --chown=user test_images ./test_images
COPY --from=web --chown=user /web/dist ./frontend/dist
RUN mkdir -p /app/data/runtime && chown -R user /app
USER user
ENV HOST=0.0.0.0 \
    PORT=7860 \
    DAWAI_RUNTIME_DIR=/app/data/runtime \
    PYTHONUNBUFFERED=1
EXPOSE 7860
CMD ["python", "run_api.py"]
