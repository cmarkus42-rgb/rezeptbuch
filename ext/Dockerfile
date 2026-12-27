# Dienst, der Rezepte aus Links, Fotos, Dateien und Gesprochenem liest
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY ext/requirements.txt .
RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.txt
COPY ext/app/ ./app/
COPY store/tagset.json store/synonyms.json ./store/
USER 1000
EXPOSE 8042
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8042/api/koennen', timeout=4)"]
# Ein Prozess: Die Vermittlung der Diktate hält ihren Stand im Speicher
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8042"]
