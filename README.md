# Fieldnotes — E-Commerce REST API

**[Live Demo](https://fieldnotes-store-m7ky.onrender.com/)** · **[Try the Products API (Swagger)](https://fieldnotes-store-m7ky.onrender.com/docs#/Catalog/products_api_products_get)**

[![Fieldnotes storefront showing the stationery collection](docs/storefront.webp)](https://fieldnotes-store-m7ky.onrender.com/)

The free demo may take 50 seconds or more to wake after inactivity.

Fieldnotes is a stationery storefront backed by **FastAPI and PostgreSQL**. Checkout locks inventory rows and checks stock in one transaction. Retrying the same checkout request with the same ID returns the original receipt.

[Walk through checkout](#two-minute-interview-walkthrough) · [Run the API tests](#api-tests) · [Explore the code](#repository-map)

Browse 30 stationery products, save favorites to your wishlist, and open dedicated bag, checkout, and order-history pages. Demo delivery costs ₹49 on item subtotals below ₹499 and is free from ₹499. The storefront calls the same API exposed in Swagger. All prices are integer paise. Checkout records a demonstration purchase without taking payment.

## Run locally with Docker Desktop

1. Extract or clone the repository and open a terminal in the folder containing `compose.yaml`.
2. With Python installed, generate local secrets once (on Windows, `py` also works).

   ```sh
   python -c "import secrets; print('JWT_SECRET='+secrets.token_hex(32)+'\nPOSTGRES_PASSWORD='+secrets.token_hex(24), file=open('.env','x'))"
   ```

3. Start the database and application.

   ```sh
   docker compose up --build -d
   ```

4. Open [the store](http://localhost:8000), [Swagger UI](http://localhost:8000/docs) or [the health check](http://localhost:8000/health). To stop, run `docker compose down`. The named volume retains customers and orders.

## Two-minute interview walkthrough

- Open the collection, filter to Journals and select **Add to bag**. Register a demo account, change the quantity, then select **Continue to checkout** to review delivery and place a demo order. Open **View my orders** to show the receipt.
- Open **API docs** and run `GET /api/products` to see the updated stock. Use `POST /api/auth/login`, copy the returned access token and paste it into Swagger's **Authorize** dialog. Run `GET /api/orders` to see the same order.
- Open `app/shop.py` at `checkout`. A PostgreSQL row lock serializes changes to one customer's cart. Inventory rows are locked in product ID order. Stock deduction, order lines and cart clearing commit together. Each completed order stores a snapshot of the purchased names and prices.
- Open `tests/test_store.py` to show a duplicate request producing one order, insufficient stock rolling back every line, and role-based status changes.
- For an admin demonstration on your own instance, register a separate account and run `docker compose exec web python -m app.promote YOUR_EMAIL`. Sign in through Swagger. Create a category and product or advance a known order through placed, packed, shipped and delivered. Public registration always creates a customer.

## Repository map

| Location | Responsibility |
| --- | --- |
| app/main.py | FastAPI setup, Swagger assets, health and storefront routes |
| app/db.py | SQLAlchemy tables and request-scoped sessions |
| app/auth.py | Registration, scrypt password hashing, expiring JWTs, role checks |
| app/shop.py | Catalog, cart, order transactions and admin operations |
| app/catalog.py | Starter collection and inventory |
| app/static/ | Responsive storefront, artwork and API client |
| tests/test_store.py | PostgreSQL integration tests with FastAPI TestClient |
| .github/workflows/test.yml | Runs tests on pushes and pull requests |
| Dockerfile, compose.yaml, render.yaml | Container, local stack and deployment blueprint |

## API tests

With Python 3.12 and a dedicated disposable PostgreSQL database, install `requirements-dev.txt`, set `TEST_DATABASE_URL` to that database and run `python -m pytest -q`. The suite creates test accounts and orders and changes inventory. CI creates a fresh PostgreSQL 16 service per run.

## GitHub and public deployment

In Render, select **New → Blueprint**, connect your GitHub repository and review the web service and PostgreSQL plan before deploying. The blueprint supplies the internal database URL and a generated JWT secret. After deployment, open the assigned service URL, check /health and place a demo order in a fresh browser session. Put the verified service URL in the GitHub repository's **About → Website** field and add GitHub and Live Demo links next to the résumé project title.

The included blueprint selects free plans. Render's free web service can sleep and its free database has a limited lifetime. Review [Render's hosting limits](https://render.com/docs/free) before relying on this for a long-term résumé link. For an always-on store, choose an always-on web plan and persistent PostgreSQL plan in your own account.

This demo targets a single application instance and initializes its schema on startup. For schema changes on an existing database, introduce versioned migrations before rollout.
