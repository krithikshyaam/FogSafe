"""EC2 entry point: gunicorn --no-control-socket --bind 127.0.0.1:8000 wsgi:app."""
from app import app

# Select the instance role for this server. Local python app.py stays unchanged.
app.config["USE_EC2_ROLE"] = True
