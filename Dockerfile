FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONPATH=/srv/backend DATA_DIR=/data HF_HOME=/models OMP_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 poppler-utils tesseract-ocr tesseract-ocr-hin \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home echoapp && mkdir /data /models && chown echoapp /data /models
COPY backend/requirements.lock backend/
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt python -m pip install --no-cache-dir -r backend/requirements.lock
# Only Python sources, the dependency lock and the shared sample pass .dockerignore.
COPY --chown=echoapp:echoapp . .
USER echoapp
ENV ENVIRONMENT=production
EXPOSE 8000
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--workers","1"]
