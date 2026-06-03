import os
import time
import logging
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import declarative_base, sessionmaker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://devops_user:devops_password@localhost:5432/devops_db")
FALLBACK_TO_SQLITE = os.getenv("FALLBACK_TO_SQLITE", "true").lower() == "true"

# Resilience Pattern: Connection retry with fallback
engine = None
SessionLocal = None
Base = declarative_base()

max_retries = 5
retry_interval = 2

for attempt in range(1, max_retries + 1):
    try:
        logger.info(f"Connecting to database (Attempt {attempt}/{max_retries})...")
        if DATABASE_URL.startswith("postgresql"):
            # Set shorter connect timeout so we don't hang too long during retries
            engine = create_engine(DATABASE_URL, connect_args={"connect_timeout": 5})
        else:
            engine = create_engine(DATABASE_URL)
        
        # Test connection
        with engine.connect() as conn:
            logger.info("Successfully connected to the database!")
            break
    except Exception as e:
        logger.warning(f"Database connection failed: {e}")
        if attempt == max_retries:
            if FALLBACK_TO_SQLITE:
                logger.warning("Could not connect to PostgreSQL. Falling back to local SQLite database for development.")
                DATABASE_URL = "sqlite:///./devops.db"
                engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
            else:
                logger.error("Failed to connect to PostgreSQL and fallback is disabled. Exiting.")
                raise e
        else:
            time.sleep(retry_interval)
            retry_interval *= 2

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
