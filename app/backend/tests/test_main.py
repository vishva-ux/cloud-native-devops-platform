import os
import pytest
from fastapi.testclient import TestClient

# Configure testing environment to use SQLite fallback
os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["FALLBACK_TO_SQLITE"] = "true"

from src.main import app
from src.database import Base, engine

client = TestClient(app)

@pytest.fixture(scope="module", autouse=True)
def setup_database():
    # Make sure we start clean
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    # Seed database for testing
    from src.database import SessionLocal
    from src import schemas, crud
    db = SessionLocal()
    seed_services = [
        schemas.ServiceCreate(name="auth-service", description="Handles user authentication and JWT validation", status="Healthy", owner="Security Team", replica_count=3),
        schemas.ServiceCreate(name="catalog-service", description="Manages the product catalog database queries", status="Healthy", owner="Catalog Team", replica_count=2),
        schemas.ServiceCreate(name="payment-gateway", description="Integrates with stripe/paypal API providers", status="Healthy", owner="Billing Team", replica_count=2),
        schemas.ServiceCreate(name="notification-worker", description="Asynchronously sends emails and SMS notices", status="Degraded", owner="Comm Team", replica_count=1),
    ]
    for service in seed_services:
        crud.create_service(db, service)
        
    crud.create_user(db, schemas.UserCreate(
        username="admin",
        email="admin@devopsplatform.com",
        password="adminpassword"
    ))
    db.close()
    
    yield
    # Cleanup database
    Base.metadata.drop_all(bind=engine)
    if os.path.exists("./test.db"):
        os.remove("./test.db")

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "UP"
    assert json_data["database"] == "CONNECTED"

def test_metrics_endpoint():
    response = client.get("/metrics")
    assert response.status_code == 200
    assert "http_requests_total" in response.text or "process_cpu_seconds_total" in response.text

def test_read_services():
    response = client.get("/api/services")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    # Check that at least the seeded services exist
    assert len(data) >= 4
    names = [s["name"] for s in data]
    assert "auth-service" in names

def test_auth_and_crud_workflow():
    # 1. Register a test user
    register_payload = {
        "username": "testuser",
        "email": "test@devopsplatform.com",
        "password": "testpassword123"
    }
    response = client.post("/api/auth/register", json=register_payload)
    assert response.status_code == 201
    user_data = response.json()
    assert user_data["username"] == "testuser"
    
    # 2. Login to get token
    login_payload = {
        "username": "testuser",
        "password": "testpassword123"
    }
    response = client.post("/api/auth/login", data=login_payload)
    assert response.status_code == 200
    token_data = response.json()
    assert "access_token" in token_data
    token = token_data["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    
    # 3. Create service (authenticated)
    new_service = {
        "name": "order-service",
        "description": "Manages client cart checkouts",
        "status": "Healthy",
        "owner": "Checkout Team",
        "replica_count": 2
    }
    response = client.post("/api/services", json=new_service, headers=headers)
    assert response.status_code == 201
    service_data = response.json()
    assert service_data["name"] == "order-service"
    service_id = service_data["id"]
    
    # 4. Read the created service
    response = client.get(f"/api/services/{service_id}")
    assert response.status_code == 200
    assert response.json()["name"] == "order-service"
    
    # 5. Update the service (authenticated)
    update_payload = {"replica_count": 4, "status": "Degraded"}
    response = client.put(f"/api/services/{service_id}", json=update_payload, headers=headers)
    assert response.status_code == 200
    updated_data = response.json()
    assert updated_data["replica_count"] == 4
    assert updated_data["status"] == "Degraded"
    
    # 6. Delete the service (authenticated)
    response = client.delete(f"/api/services/{service_id}", headers=headers)
    assert response.status_code == 200
    
    # 7. Confirm deleted
    response = client.get(f"/api/services/{service_id}")
    assert response.status_code == 404
