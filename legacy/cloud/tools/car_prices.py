"""Original car-shop economy for the game (our own formula, not taken from any other game).
price = class base x PR curve x tuner-popularity demand x era factor x exotic factor, rounded to a shop-friendly number.
Also assigns a dealer tier (Starter / Street / Sport / Pro / Exotic / Hypercar) and a rarity for RNG crates."""
import json, math
CJ = json.load(open("car_database.json")); cars = CJ["cars"]
EXOTIC = ("Ferrari", "Lamborghini", "McLaren", "Porsche", "Audi R8", "Ford GT", "Nissan GT-R", "Acura NSX", "Honda NSX", "Lexus LFA")
def rnd(x):
    step = 250 if x < 10000 else 500 if x < 50000 else 1000 if x < 150000 else 5000
    return int(round(x / step) * step)
for c in cars:
    pr = c["base_rating"]
    base = 4000 * math.exp((pr - 100) / 165)                    # ~4k at PR 100, ~58k at PR 550, ~600k at PR 950
    demand = 1 + 0.06 * (c["tuner_popularity"] - 3)             # popular tuner cars cost a bit more
    yr = c["year_start"]
    era = 1.25 if yr < 1975 else 1.10 if yr < 1990 else 1.0      # classics carry a collector premium
    name = f'{c["make"]} {c["model"]}'
    exotic = 1.6 if any(name.startswith(e) or e in name for e in EXOTIC) else 1.0
    c["shop_price"] = rnd(base * demand * era * exotic)
    c["dealer_tier"] = ("Starter" if pr < 300 else "Street" if pr < 450 else "Sport" if pr < 600 else "Pro" if pr < 750 else "Exotic" if pr < 850 else "Hypercar")
    c["rarity"] = ("common" if c["shop_price"] < 15000 else "uncommon" if c["shop_price"] < 40000 else "rare" if c["shop_price"] < 100000 else "epic" if c["shop_price"] < 300000 else "legendary")
    c["sell_back_pct"] = 70
CJ["car_economy"] = {"formula": "4000*exp((PR-100)/165) * (1+0.06*(popularity-3)) * era(1.25 pre-1975, 1.10 pre-1990) * exotic 1.6", "sell_back_pct": 70,
                     "tiers": ["Starter <300", "Street 300-449", "Sport 450-599", "Pro 600-749", "Exotic 750-849", "Hypercar 850+"]}
json.dump(CJ, open("car_database.json", "w"), indent=2)
cars.sort(key=lambda c: c["shop_price"])
import collections
print(collections.Counter(c["dealer_tier"] for c in cars))
for c in cars[:5] + cars[50:53] + cars[-5:]: print(f'{c["make"]} {c["model"]} {c["generation"]}: PR {c["base_rating"]} {c["base_class"]} -> ${c["shop_price"]:,} ({c["dealer_tier"]}, {c["rarity"]})')
