# Dawai Dost: one container = Flask API + pharmacist site (/) + patient app (/patient/) + caregiver app (/caregiver/).
# Keys are NOT in this image: set them as environment variables on the host (Render > Environment).

FROM node:22-slim AS web
WORKDIR /web
COPY pharmacist/package.json pharmacist/package-lock.json ./pharmacist/
COPY dawai-patient/package.json dawai-patient/package-lock.json ./dawai-patient/
COPY caregiver-app/package.json caregiver-app/package-lock.json ./caregiver-app/
RUN cd pharmacist && npm install --no-audit --no-fund \
 && cd ../dawai-patient && npm install --no-audit --no-fund \
 && cd ../caregiver-app && npm install --no-audit --no-fund
COPY pharmacist/ ./pharmacist/
COPY dawai-patient/ ./dawai-patient/
COPY caregiver-app/ ./caregiver-app/
# Same site for everything, so the apps call the API at '' (same address) and need no CORS or URLs.
RUN cd pharmacist && npx vite build \
 && cd ../dawai-patient && npx vite build \
 && cd ../caregiver-app && npx vite build

FROM python:3.12-slim
RUN useradd -m -u 1000 user
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=user backend ./backend
COPY --chown=user run_api.py ./
COPY --chown=user test_images ./test_images
# Recorded demo runs (?replay=N): the screens work even before a Gemini key is set.
COPY --chown=user tests/fixtures/transcripts ./tests/fixtures/transcripts
COPY --chown=user live_outputs/all_6_images ./live_outputs/all_6_images
COPY --from=web --chown=user /web/pharmacist/dist ./frontend/dist
COPY --from=web --chown=user /web/dawai-patient/dist ./frontend/patient-dist
COPY --from=web --chown=user /web/caregiver-app/dist ./frontend/caregiver-dist
RUN mkdir -p /app/data/runtime && chown -R user /app
USER user
ENV HOST=0.0.0.0 \
    PORT=10000 \
    DAWAI_RUNTIME_DIR=/app/data/runtime \
    PYTHONUNBUFFERED=1
EXPOSE 10000
CMD ["python", "run_api.py"]
