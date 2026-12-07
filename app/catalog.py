from sqlalchemy import select
from .db import Session, Product, Category, Inventory

def seed():
    with Session.begin() as db:
        if db.scalar(select(Category.id).limit(1)):
            return
        categories = [Category(name=n) for n in ("Journals","Prints","Desk goods")]
        db.add_all(categories)
        db.flush()
        rows = [
            (0,"Forest Ledger","Clothbound dotted journal in pine green.",395,"forest"),
            (1,"Solstice No. 1","A terracotta sun study on textured A4 paper.",550,"sun"),
            (2,"Grid Memo Pad","Tear-off graph sheets for everyday ideas.",185,"grid"),
            (0,"Clay Pocketbook","A pocket companion with warm ivory pages.",245,"clay"),
            (1,"Blue Hour","A cobalt landscape study on matte A4 paper.",490,"blue"),
            (2,"Weekly Desk Pad","An undated planner for the week ahead.",320,"week"),
        ]
        for index,name,description,rupees,art in rows:
            p = Product(category_id=categories[index].id,name=name,description=description,price_paise=rupees*100,art=art)
            db.add(p)
            db.flush()
            db.add(Inventory(product_id=p.id,stock=200))
