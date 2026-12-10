import os
from sqlalchemy import create_engine, ForeignKey, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

url = os.environ["DATABASE_URL"]
if url.startswith(("postgresql://", "postgres://")):
    url = "postgresql+psycopg://" + url.split("://", 1)[1]
engine = create_engine(url, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    role: Mapped[str] = mapped_column(default="customer")

class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)

class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    name: Mapped[str]
    description: Mapped[str]
    price_paise: Mapped[int]
    art: Mapped[str] = mapped_column(default="book")

class Inventory(Base):
    __tablename__ = "inventory"
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"),primary_key=True)
    stock: Mapped[int]
    __table_args__ = (CheckConstraint("stock >= 0"),)

class WishlistItem(Base):
    __tablename__ = "wishlist_items"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), primary_key=True)

class CartItem(Base):
    __tablename__ = "cart_items"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"),primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"),primary_key=True)
    quantity: Mapped[int]
    __table_args__ = (CheckConstraint("quantity > 0"),)

class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    request_id: Mapped[str]
    status: Mapped[str] = mapped_column(default="placed")
    total_paise: Mapped[int]
    __table_args__ = (UniqueConstraint("user_id","request_id"),)

class OrderItem(Base):
    __tablename__ = "order_items"
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"),primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"),primary_key=True)
    name: Mapped[str]
    price_paise: Mapped[int]
    quantity: Mapped[int]

def database():
    with Session() as session:
        yield session
