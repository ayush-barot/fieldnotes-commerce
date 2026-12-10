from uuid import UUID
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .auth import customer, admin
from .db import database, User, Category, Product, Inventory, CartItem, Order, OrderItem, WishlistItem

router = APIRouter(prefix="/api")
class CategoryInput(BaseModel):
    name: str = Field(min_length=1,max_length=64,pattern=r"\S")

class ProductInput(CategoryInput):
    description: str = Field(min_length=1,max_length=240)
    category_id: int
    price_paise: int = Field(gt=0,le=10000000)
    stock: int = Field(ge=0,le=100000)

class Quantity(BaseModel):
    quantity: int = Field(ge=0,le=99)

class Checkout(BaseModel):
    request_id: UUID
    expected_total_paise: int | None = Field(default=None, ge=0)

class Status(BaseModel):
    status: Literal["packed","shipped","delivered"]

@router.get("/categories",tags=["Catalog"])
def categories(db: Session=Depends(database)):
    return db.scalars(select(Category).order_by(Category.id)).all()

@router.post("/categories",tags=["Administration"],dependencies=[Depends(admin)],status_code=201)
def create_category(data: CategoryInput, db: Session=Depends(database)):
    c = Category(name=data.name.strip())
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Category already exists")
    return c

@router.post("/products",tags=["Administration"],dependencies=[Depends(admin)],status_code=201)
def create_product(data: ProductInput,db: Session=Depends(database)):
    if not db.get(Category,data.category_id):
        raise HTTPException(404,"Category not found")
    p = Product(**data.model_dump(exclude={"stock"}))
    db.add(p)
    db.flush()
    db.add(Inventory(product_id=p.id,stock=data.stock))
    db.commit()
    return p

@router.get("/products",tags=["Catalog"])
def products(db: Session=Depends(database)):
    rows = db.execute(select(Product,Inventory.stock,Category.name).join(Inventory).join(Category).order_by(Product.id))
    return [dict(id=p.id,name=p.name,description=p.description,price_paise=p.price_paise,art=p.art,category=c,stock=s) for p,s,c in rows]

def lock_cart(db,user):
    db.scalar(select(User.id).where(User.id==user.id).with_for_update())

@router.get("/wishlist", tags=["Wishlist"])
def wishlist(user: User = Depends(customer), db: Session = Depends(database)):
    return db.scalars(select(WishlistItem.product_id).where(WishlistItem.user_id == user.id)
                      .order_by(WishlistItem.product_id)).all()

@router.put("/wishlist/{product_id}", tags=["Wishlist"])
def save_item(product_id: int, user: User = Depends(customer), db: Session = Depends(database)):
    lock_cart(db, user)
    if not db.get(Product, product_id):
        raise HTTPException(404, "Product not found")
    if not db.get(WishlistItem, (user.id, product_id)):
        db.add(WishlistItem(user_id=user.id, product_id=product_id))
    db.commit()
    return {"saved": True}

@router.delete("/wishlist/{product_id}", tags=["Wishlist"])
def unsave_item(product_id: int, user: User = Depends(customer), db: Session = Depends(database)):
    lock_cart(db, user)
    db.execute(delete(WishlistItem).where(WishlistItem.user_id == user.id,
                                           WishlistItem.product_id == product_id))
    db.commit()
    return {"saved": False}

DELIVERY_FEE_PAISE = 4900
FREE_DELIVERY_PAISE = 49900

def pricing(subtotal):
    delivery = DELIVERY_FEE_PAISE if 0 < subtotal < FREE_DELIVERY_PAISE else 0
    return dict(subtotal_paise=subtotal, delivery_paise=delivery, total_paise=subtotal + delivery,
                free_delivery_threshold_paise=FREE_DELIVERY_PAISE, standard_delivery_paise=DELIVERY_FEE_PAISE)

def get_cart(db,user):
    rows = db.execute(select(CartItem,Product).join(Product).where(CartItem.user_id==user.id).order_by(Product.id))
    items = [dict(product_id=p.id,name=p.name,quantity=i.quantity,price_paise=p.price_paise) for i,p in rows]
    subtotal = sum(i["price_paise"] * i["quantity"] for i in items)
    return dict(items=items, total_paise=subtotal, pricing=pricing(subtotal))

@router.get("/cart",tags=["Cart"])
def cart(user: User=Depends(customer),db: Session=Depends(database)):
    return get_cart(db,user)

@router.put("/cart/{product_id}",tags=["Cart"])
def set_quantity(product_id: int,data: Quantity,user: User=Depends(customer),db: Session=Depends(database)):
    lock_cart(db,user)
    inventory = db.get(Inventory,product_id)
    if not inventory:
        raise HTTPException(404,"Product not found")
    if data.quantity > inventory.stock:
        raise HTTPException(409,"Insufficient stock")
    item = db.get(CartItem,(user.id,product_id))
    if item and not data.quantity:
        db.delete(item)
    elif item:
        item.quantity = data.quantity
    elif data.quantity:
        db.add(CartItem(user_id=user.id,product_id=product_id,quantity=data.quantity))
    result = get_cart(db,user)
    db.commit()
    return result

def receipt(db,order):
    items = db.scalars(select(OrderItem).where(OrderItem.order_id==order.id).order_by(OrderItem.product_id)).all()
    subtotal = sum(line.price_paise * line.quantity for line in items)
    return dict(id=order.id, status=order.status, total_paise=order.total_paise, items=items,
                subtotal_paise=subtotal, delivery_paise=order.total_paise - subtotal)

@router.post("/orders",tags=["Orders"])
def checkout(data: Checkout,user: User=Depends(customer),db: Session=Depends(database)):
    lock_cart(db,user)
    key = str(data.request_id)
    prior = db.scalar(select(Order).where(Order.user_id==user.id,Order.request_id==key))
    if prior:
        return receipt(db,prior)
    basket = get_cart(db,user)
    if not basket["items"]:
        raise HTTPException(409,"Your cart is empty")
    total = basket["pricing"]["total_paise"]
    if data.expected_total_paise is not None and data.expected_total_paise != total:
        raise HTTPException(409, "Your bag total has changed. Refresh to review the latest price.")
    order = Order(user_id=user.id,request_id=key,total_paise=total)
    db.add(order)
    db.flush()
    for line in basket["items"]:
        inventory = db.scalar(select(Inventory).where(Inventory.product_id==line["product_id"]).with_for_update())
        if inventory.stock < line["quantity"]:
            raise HTTPException(409,f"Insufficient stock for {line['name']}")
        inventory.stock -= line["quantity"]
        db.add(OrderItem(order_id=order.id,**line))
    db.execute(delete(CartItem).where(CartItem.user_id==user.id))
    result = receipt(db,order)
    db.commit()
    return result

@router.get("/orders",tags=["Orders"])
def orders(user: User=Depends(customer),db: Session=Depends(database)):
    return [receipt(db,o) for o in db.scalars(select(Order).where(Order.user_id==user.id).order_by(Order.id.desc()))]

@router.patch("/orders/{order_id}",tags=["Administration"],dependencies=[Depends(admin)])
def update_status(order_id: int,data: Status,db: Session=Depends(database)):
    o = db.scalar(select(Order).where(Order.id==order_id).with_for_update())
    if not o:
        raise HTTPException(404,"Order not found")
    transitions = {"placed":"packed","packed":"shipped","shipped":"delivered"}
    if data.status != o.status and transitions.get(o.status) != data.status:
        raise HTTPException(409,"Order statuses must advance one step at a time")
    o.status = data.status
    db.commit()
    return receipt(db,o)
