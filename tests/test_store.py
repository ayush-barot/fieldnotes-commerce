import os
from uuid import uuid4
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi.testclient import TestClient

# Explicit test URL prevents accidental writes to the deployed database.
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
os.environ["JWT_SECRET"] = "local-tests-only-test-secret-of-at-least-32"
from app.main import app
from app.db import Session, User
from sqlalchemy import select

@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c

def buyer(c):
    data = {"email":f"{uuid4().hex}@example.com","password":"test-pass-123"}
    response = c.post("/api/auth/register",json=data)
    assert response.status_code == 201
    token = c.post("/api/auth/login",json=data).json()["access_token"]
    return {"Authorization":"Bearer "+token},data

def test_storefront_and_swagger(client):
    for path in ["/","/health","/docs","/swagger-assets/swagger-ui-bundle.js","/openapi.json"]:
        assert client.get(path).status_code == 200
    assert client.get("/api/cart").status_code == 401

def test_lifecycle(client):
    auth, data = buyer(client)
    item = client.get("/api/products").json()[0]
    path = "/api/cart/"+str(item["id"])
    assert client.put(path,json={"quantity":100},headers=auth).status_code == 422
    assert client.put(path,json={"quantity":2},headers=auth).json()["total_paise"] == item["price_paise"]*2
    payload = {"request_id":str(uuid4())}
    def checkout(_):
        return client.post("/api/orders",headers=auth,json=payload).json()
    with ThreadPoolExecutor(2) as pool:
        first,repeat = pool.map(checkout,range(2))
    assert first["id"] == repeat["id"]
    assert first["items"][0]["quantity"] == 2
    assert client.get("/api/cart",headers=auth).json()["items"] == []
    assert client.get("/api/products").json()[0]["stock"] == item["stock"]-2
    other,_ = buyer(client)
    assert client.get("/api/orders",headers=other).json()==[]
    route = "/api/orders/"+str(first["id"])
    assert client.patch(route,headers=other,json={"status":"packed"}).status_code==403
    with Session.begin() as db:
        db.scalar(select(User).where(User.email==data["email"])).role="admin"
    assert client.patch(route,headers=auth,json={"status":"delivered"}).status_code==409
    for status in ("packed","shipped","delivered"):
        assert client.patch(route,headers=auth,json={"status":status}).json()["status"] == status

def test_stock_atomicity(client):
    staff, data = buyer(client)
    with Session.begin() as db:
        db.scalar(select(User).where(User.email==data["email"])).role="admin"
    category = client.post("/api/categories",headers=staff,json={"name":uuid4().hex}).json()
    def product(name):
        return client.post("/api/products",headers=staff,json=dict(category_id=category["id"],name=name,description="Test edition",price_paise=100,stock=1)).json()["id"]
    a,b=product("First"),product("Last")
    customer,_=buyer(client)
    competitor,_=buyer(client)
    for headers,product_id in [(customer,a),(customer,b),(competitor,b)]:
        assert client.put(f"/api/cart/{product_id}",headers=headers,json={"quantity":1}).status_code==200
    for headers, expected in [(competitor,200),(customer,409)]:
        assert client.post("/api/orders",headers=headers,json={"request_id":str(uuid4())}).status_code==expected
    stock={p["id"]:p["stock"] for p in client.get("/api/products").json()}
    assert stock[a]==1 and stock[b]==0
    assert len(client.get("/api/cart",headers=customer).json()["items"])==2
    assert client.get("/api/orders",headers=customer).json()==[]

def test_shopping_pages_and_receipts(client):
    for page in ("wishlist", "bag", "checkout", "orders", "confirmation/1"):
        response = client.get("/" + page)
        assert response.status_code == 200 and 'id="screen"' in response.text
        assert 'class="hero"' not in response.text
    from app.catalog import seed
    before = client.get("/api/products").json()
    seed()
    assert len(before) >= 30
    assert client.get("/api/products").json() == before
    a, _ = buyer(client)
    b, _ = buyer(client)
    item = next(p for p in before if p["name"] == "Forest Ledger")
    wishlist = f"/api/wishlist/{item['id']}"
    for _ in range(2):
        assert client.put(wishlist, headers=a).is_success
    assert client.get("/api/wishlist", headers=a).json() == [item["id"]]
    assert client.get("/api/wishlist", headers=b).json() == []
    assert client.delete(wishlist, headers=a).is_success
    assert client.get("/api/wishlist", headers=a).json() == []
    cart_url = f"/api/cart/{item['id']}"
    for quantity, fee in [(2, 0), (1, 4900)]:
        quote = client.put(cart_url, json={"quantity":quantity}, headers=a).json()["pricing"]
        assert quote["delivery_paise"] == fee
        assert quote["total_paise"] == item["price_paise"]*quantity + fee
    key = str(uuid4())
    assert client.post("/api/orders", json={"request_id":key, "expected_total_paise":1}, headers=a).status_code == 409
    order = client.post("/api/orders", json={"request_id":key, "expected_total_paise":quote["total_paise"]}, headers=a).json()
    assert order["delivery_paise"] == 4900
    assert order["total_paise"] == quote["total_paise"]
    assert client.get("/api/orders", headers=a).json()[0] == order
