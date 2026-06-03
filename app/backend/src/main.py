import logging
import os
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from prometheus_fastapi_instrumentator import Instrumentator

from .database import engine, Base, get_db
from . import models, schemas, crud, auth

# Environment version configuration (for Canary mesh demonstration)
VERSION = os.getenv("VERSION", "v1")

# Setup Logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize database tables
try:
    logger.info("Initializing database tables...")
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables initialized successfully!")
    
    # Insert seed data if empty
    db = next(get_db())
    if db.query(models.Service).count() == 0:
        logger.info("Database is empty. Seeding default microservices...")
        seed_services = [
            schemas.ServiceCreate(name="auth-service", description="Handles user authentication and JWT validation", status="Healthy", owner="Security Team", replica_count=3),
            schemas.ServiceCreate(name="catalog-service", description="Manages the product catalog database queries", status="Healthy", owner="Catalog Team", replica_count=2),
            schemas.ServiceCreate(name="payment-gateway", description="Integrates with stripe/paypal API providers", status="Healthy", owner="Billing Team", replica_count=2),
            schemas.ServiceCreate(name="notification-worker", description="Asynchronously sends emails and SMS notices", status="Degraded", owner="Comm Team", replica_count=1),
        ]
        for service in seed_services:
            crud.create_service(db, service)
        
        # Seed a default admin user
        # username: admin, password: adminpassword
        if db.query(models.User).filter(models.User.username == "admin").count() == 0:
            crud.create_user(db, schemas.UserCreate(
                username="admin",
                email="admin@devopsplatform.com",
                password="adminpassword"
            ))
            logger.info("Default admin user created (admin / adminpassword)")
        db.close()
except Exception as e:
    logger.error(f"Error during database initialization/seeding: {e}")

# Initialize FastAPI app
app = FastAPI(
    title="Cloud-Native DevOps Platform API",
    description="Backend service catalog API with built-in telemetry, auth, and health checks",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For development. In production, define origin URLs.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Enable Prometheus metrics scraping
Instrumentator().instrument(app).expose(app, endpoint="/metrics")

# --- System & Observability Endpoints ---

@app.get("/health", status_code=status.HTTP_200_OK)
def health_check(db: Session = Depends(get_db)):
    """
    SRE Health Check Endpoint (Liveness/Readiness probe target)
    Checks application status and database connectivity.
    """
    try:
        # Check database health
        db.execute(models.Base.metadata.tables['services'].select().limit(1))
        return {
            "status": "UP",
            "database": "CONNECTED",
            "telemetry": "OK",
            "version": VERSION
        }
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database connection failure: {str(e)}"
        )

# --- Authentication Endpoints ---

@app.post("/api/auth/register", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    db_username = crud.get_user_by_username(db, username=user.username)
    if db_username:
        raise HTTPException(status_code=400, detail="Username already registered")
    db_email = crud.get_user_by_email(db, email=user.email)
    if db_email:
        raise HTTPException(status_code=400, detail="Email already registered")
    return crud.create_user(db=db, user=user)

@app.post("/api/auth/login", response_model=schemas.Token)
def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.username == form_data.username).first()
    if not user or not auth.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = auth.create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/auth/me", response_model=schemas.UserOut)
def read_users_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user

# --- Service Catalog (CRUD) Endpoints ---

@app.get("/api/services", response_model=list[schemas.ServiceOut])
def read_services(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """Get list of active microservices (Public endpoint)"""
    return crud.get_services(db, skip=skip, limit=limit)

@app.get("/api/services/{service_id}", response_model=schemas.ServiceOut)
def read_service(service_id: int, db: Session = Depends(get_db)):
    """Get detail for a specific microservice (Public endpoint)"""
    db_service = crud.get_service(db, service_id=service_id)
    if db_service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return db_service

@app.post("/api/services", response_model=schemas.ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(service: schemas.ServiceCreate, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Register a new microservice in the catalog (Secured endpoint)"""
    db_service = crud.get_service_by_name(db, name=service.name)
    if db_service:
        raise HTTPException(status_code=400, detail="Service with this name already exists")
    return crud.create_service(db=db, service=service)

@app.put("/api/services/{service_id}", response_model=schemas.ServiceOut)
def update_service(service_id: int, service_update: schemas.ServiceUpdate, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Update details of a microservice (Secured endpoint)"""
    db_service = crud.update_service(db=db, service_id=service_id, service_update=service_update)
    if db_service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return db_service

@app.delete("/api/services/{service_id}", response_model=schemas.ServiceOut)
def delete_service(service_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Deregister a microservice from the catalog (Secured endpoint)"""
    db_service = crud.delete_service(db=db, service_id=service_id)
    if db_service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return db_service
