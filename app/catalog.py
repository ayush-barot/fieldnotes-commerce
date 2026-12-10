from sqlalchemy import select, text
from .db import Session, Product, Category, Inventory

def seed():
    with Session.begin() as db:
        # Multiple web workers can start together on a deployment.
        db.execute(text("SELECT pg_advisory_xact_lock(73109224)"))
        categories = []
        for name in ("Journals", "Prints", "Desk goods"):
            category = db.scalar(select(Category).where(Category.name == name))
            if category is None:
                category = Category(name=name)
                db.add(category)
                db.flush()
            categories.append(category)
        existing = set(db.execute(select(Product.category_id, Product.name)))
        rows = [
            (0,"Forest Ledger","Clothbound dotted journal in pine green.",395,"forest"),
            (1,"Solstice No. 1","A terracotta sun study on textured A4 paper.",550,"sun"),
            (2,"Grid Memo Pad","Tear-off graph sheets for everyday ideas.",185,"grid"),
            (0,"Clay Pocketbook","A pocket companion with warm ivory pages.",245,"clay"),
            (1,"Blue Hour","A cobalt landscape study on matte A4 paper.",490,"blue"),
            (2,"Weekly Desk Pad","An undated planner for the week ahead.",320,"week"),
            (0,"Indigo Fieldbook","A ruled linen notebook for notes on the road.",365,"indigo"),
            (1,"Coastal Lines","An A4 tide study in indigo and cream.",525,"coast"),
            (2,"Daily Task Pad","A perforated daily list with space for priorities.",210,"list"),
            (0,"Saffron Sketchbook","Heavy blank pages for pencil and ink.",465,"ochre"),
            (1,"Terrace Steps","A geometric print inspired by stepped courtyards.",610,"terrace"),
            (2,"Project Planner","A landscape pad for milestones and deadlines.",345,"plan"),
            (0,"Moss Travel Log","Pocket pages for routes and observations.",295,"moss"),
            (1,"Lunar Calendar","A monochrome study of the lunar cycle.",590,"lunar"),
            (2,"Index Card Set","Thirty ruled cards for notes and revision.",175,"index"),
            (0,"Rose Diary","A rose cloth journal with undated entries.",420,"rose"),
            (1,"Ochre Valley","Layered hills printed on warm art paper.",515,"valley"),
            (2,"Meeting Notes","A tear-off pad for agendas and action items.",235,"meeting"),
            (0,"Slate Dot Journal","A graphite cover with a fine dot grid.",410,"slate"),
            (1,"Monsoon Window","An abstract rain print in deep teal.",575,"rain"),
            (2,"Habit Tracker","A monthly grid for recording daily routines.",225,"habit"),
            (0,"Lemon Pocket Notes","A slim yellow notebook with plain pages.",195,"lemon"),
            (1,"Orchard Study","A botanical composition in olive and blush.",565,"orchard"),
            (2,"Reading List Pad","Keep book titles and short reviews together.",205,"reading"),
            (0,"Ocean Writing Book","Sewn pages and a blue wraparound cover.",455,"ocean"),
            (1,"Sand Dunes","A landscape print in sand and burnt sienna.",535,"dune"),
            (2,"Correspondence Cards","A boxed set of blank letterpress note cards.",350,"note-cards"),
            (0,"Burgundy Ledger","Wide ruled pages bound in burgundy cloth.",445,"wine"),
            (1,"Evening Arc","An architectural arch in dusty pink and plum.",585,"arc"),
            (2,"Sketch Memo Block","A square block of unlined drawing paper.",260,"block"),
        ]
        for index,name,description,rupees,art in rows:
            if (categories[index].id, name) in existing:
                continue
            p = Product(category_id=categories[index].id,name=name,description=description,price_paise=rupees*100,art=art)
            db.add(p)
            db.flush()
            db.add(Inventory(product_id=p.id,stock=200))
