import { DAY_KEYS } from "../utils/venueHours.js";

/** Builds the 7-day working-hours array (0 = Sunday … 6 = Saturday). */
function week(open, close, closedDays = []) {
  return DAY_KEYS.map((_, day) =>
    closedDays.includes(day)
      ? { day, open: "", close: "", closedAllDay: true }
      : { day, open, close, closedAllDay: false }
  );
}

function menu(categories) {
  return categories.map((category, index) => ({ ...category, sortOrder: index }));
}

function category(id, name, rows) {
  return {
    id,
    name,
    sortOrder: 0,
    items: rows.map((row, index) => ({
      id: `${id}-${index + 1}`,
      categoryId: id,
      name: row.name,
      description: row.description,
      price: row.price,
      image: row.image ?? "",
      isAvailable: row.isAvailable ?? true,
    })),
  };
}

const L = (ar, en, fr) => ({ ar, en, fr });

/* ---------------------------------------------------------------- cafes */

const beanCorner = {
  id: "bean-corner",
  type: "cafes",
  name: L("بان كورنر", "Bean Corner", "Bean Corner"),
  description: L(
    "قهوة مختصّة ومعجنات طازجة وركن هادئ للعمل.",
    "Specialty coffee, fresh pastries and a quiet corner to work.",
    "Café de spécialité, pâtisseries fraîches et un coin calme pour travailler."
  ),
  image: "/venue-images/bean-corner.svg",
  workingHours: week("08:00", "23:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("hot-drinks", L("مشروبات ساخنة", "Hot drinks", "Boissons chaudes"), [
      { name: L("إسبريسو", "Espresso", "Expresso"), description: L("جرعة مركّزة", "Single shot", "Double dose"), price: 45 },
      { name: L("كابتشينو", "Cappuccino", "Cappuccino"), description: L("إسبريسو وحليب مبّخ", "Espresso with steamed milk", "Expresso et lait moussé"), price: 60 },
      { name: L("قهوة تركية", "Turkish coffee", "Café turc"), description: L("مطحونة ناعمة ومحلّاة", "Finely ground, lightly sweet", "Moulu fin, légèrement sucré"), price: 50 },
    ]),
    category("cold-drinks", L("مشروبات باردة", "Cold drinks", "Boissons froides"), [
      { name: L("لاتيه مثلج", "Iced latte", "Latte glacé"), description: L("حليب بارد وإسبريسو", "Cold milk over espresso", "Lait froid sur expresso"), price: 65 },
      { name: L("عصير برتقال طازج", "Fresh orange juice", "Jus d'orange frais"), description: L("معصور عند الطلب", "Pressed to order", "Pressé à la demande"), price: 55 },
      { name: L("ليمون بالنعناع", "Lemon & mint", "Citron à la menthe"), description: L("منعّش وبارد", "Fresh and chilled", "Frais et glacé"), price: 50 },
    ]),
    category("desserts", L("حلويات", "Desserts", "Desserts"), [
      { name: L("تشيز كيك", "Cheesecake", "Cheesecake"), description: L("قطعة كريمية", "Creamy slice", "Part crémeuse"), price: 85 },
      { name: L("براوني شوكولاتة", "Chocolate brownie", "Brownie au chocolat"), description: L("مع صلصة شوكولاتة", "With chocolate sauce", "Sauce chocolat"), price: 70, isAvailable: false },
      { name: L("بقلاوة", "Baklava", "Baklava"), description: L("بقلاوة بالفستق", "Pistachio baklava", "Baklava aux pistaches"), price: 60 },
    ]),
  ]),
};

const mokaHouse = {
  id: "moka-house",
  type: "cafes",
  name: L("موكة هاوس", "Moka House", "Moka House"),
  description: L(
    "قهوة عربية وصالة رحبة وكيك منزلي.",
    "Arabic coffee, a spacious lounge and homemade cakes.",
    "Café arabe, salon spacieux et gâteaux maison."
  ),
  image: "/venue-images/moka-house.svg",
  workingHours: week("09:00", "23:59", [0]),
  manualOverride: "closed",
  menuCategories: menu([
    category("hot-drinks", L("مشروبات ساخنة", "Hot drinks", "Boissons chaudes"), [
      { name: L("قهوة عربية", "Arabic coffee", "Café arabe"), description: L("بالهيل والزعفران", "Cardamom and saffron", "Cardamome et safran"), price: 40 },
      { name: L("شاي أسود", "Black tea", "Thé noir"), description: L("مع نعناع", "With mint", "À la menthe"), price: 30 },
      { name: L("كركديه", "Hibiscus tea", "Thé de karkadé"), description: L("بارد أو ساخن", "Hot or iced", "Chaud ou glacé"), price: 35 },
    ]),
    category("cold-drinks", L("مشروبات باردة", "Cold drinks", "Boissons froides"), [
      { name: L("سموذي مانجو", "Mango smoothie", "Smoothie mangue"), description: L("مانجو طازج وحليب", "Fresh mango and milk", "Mangue fraîche et lait"), price: 75 },
      { name: L("شاي مثلج", "Iced tea", "Thé glacé"), description: L("بحبة ليمون", "With a lemon twist", "Au citron"), price: 40 },
      { name: L("كرك", "Karak tea", "Thé karak"), description: L("حليب وهيل", "Milk and cardamom", "Lait et cardamome"), price: 35 },
    ]),
    category("desserts", L("حلويات", "Desserts", "Desserts"), [
      { name: L("كنافة", "Kunafa", "Knafeh"), description: L("ساخنة بالقشطة", "Warm with cream", "Chaude à la crème"), price: 90 },
      { name: L("بسبوسة", "Basbousa", "Basbousa"), description: L("سميد وقطر", "Semolina and syrup", "Semoule et sirop"), price: 55 },
      { name: L("ماكرون", "Macaron", "Macaron"), description: L("ثلاث قطع", "Set of three", "Trois pièces"), price: 45 },
    ]),
  ]),
};

const nileBrew = {
  id: "nile-brew",
  type: "cafes",
  name: L("نايل برو", "Nile Brew", "Nile Brew"),
  description: L(
    "تحميص بدرجة ثالثة بحبوب أحادية المصدر وكولد برو.",
    "Third-wave roastery with single-origin beans and cold brew on tap.",
    "Torréfaction de troisième vague, grains d'origine unique et cold brew."
  ),
  image: "/venue-images/nile-brew.svg",
  workingHours: week("07:00", "22:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("hot-drinks", L("مشروبات ساخنة", "Hot drinks", "Boissons chaudes"), [
      { name: L("فلات وايت", "Flat white", "Flat white"), description: L("حليب مخضوض ناعم", "Velvety microfoam", "Lait velouté"), price: 65 },
      { name: L("موكا", "Mocha", "Mocha"), description: L("شوكولاتة داكنة", "Dark chocolate", "Chocolat noir"), price: 70 },
      { name: L("قهوة مقطّرة", "Filter coffee", "Café filtre"), description: L("حبوب إثيوبية", "Ethiopian beans", "Grains éthiopiens"), price: 40 },
    ]),
    category("cold-drinks", L("مشروبات باردة", "Cold drinks", "Boissons froides"), [
      { name: L("كولد برو", "Cold brew", "Cold brew"), description: L("منقوع 18 ساعة", "18-hour steep", "Infusé 18 h"), price: 70 },
      { name: L("مياه فوّارة", "Sparkling water", "Eau pétillante"), description: L("زجاجة 500 مل", "500 ml bottle", "Bouteille 50 cl"), price: 25 },
      { name: L("أمريكانو مثلج", "Iced Americano", "Americano glacé"), description: L("إسبريسو وماء بارد", "Espresso over ice", "Expresso sur glace"), price: 55 },
    ]),
    category("snacks", L("وجبات خفيفة", "Snacks", "Snacks"), [
      { name: L("كرواسون", "Croissant", "Croissant"), description: L("زبدة طازج", "Butter pastry", "Pur beurre"), price: 45 },
      { name: L("ساندويتش مشوي", "Grilled sandwich", "Sandwich grillé"), description: L("دجاج وجبن", "Chicken and cheese", "Poulet et fromage"), price: 95 },
      { name: L("طبق جرانولا", "Granola bowl", "Bol de granola"), description: L("زبادي وفواكه", "Yoghurt and fruit", "Yaourt et fruits"), price: 80 },
    ]),
  ]),
};

const dailyGrind = {
  id: "daily-grind",
  type: "cafes",
  name: L("ديلي جرايند", "Daily Grinding", "Daily Grinding"),
  description: L(
    "بار إسبريسو سريع للاعبين ذاهبين للملاعب.",
    "Fast espresso bar for players heading to the courts.",
    "Bar espresso rapide pour les joueurs en route vers les terrains."
  ),
  image: "/venue-images/daily-grind.svg",
  workingHours: week("06:00", "20:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("hot-drinks", L("مشروبات ساخنة", "Hot drinks", "Boissons chaudes"), [
      { name: L("إسبريسو مزدوج", "Double espresso", "Double expresso"), description: L("جرعة مضاعفة", "Double shot", "Double dose"), price: 50 },
      { name: L("لاتيه كراميل", "Caramel latte", "Latte caramel"), description: L("كراميل وحليب", "Caramel and milk", "Caramel et lait"), price: 70 },
      { name: L("شاي أخضر", "Green tea", "Thé vert"), description: L("أوراق كاملة", "Whole leaf", "Feuilles entières"), price: 35 },
    ]),
    category("cold-drinks", L("مشروبات باردة", "Cold drinks", "Boissons froides"), [
      { name: L("بروتين شيك", "Protein shake", "Shake protéiné"), description: L("موز وحليب", "Banana and milk", "Banane et lait"), price: 90 },
      { name: L("سموذي موز", "Banana smoothie", "Smoothie banane"), description: L("موز وشوفان", "Banana and oats", "Banane et flocons"), price: 75 },
      { name: L("مشروب غازي", "Soft drink", "Soda"), description: L("علبة 330 مل", "330 ml can", "Canette 33 cl"), price: 25 },
    ]),
    category("bites", L("وجبات خفيفة", "Bites", "Bouchées"), [
      { name: L("بار طاقة", "Energy bar", "Bar énergétique"), description: L("مكسرات وتمر", "Nuts and dates", "Noix et dattes"), price: 40 },
      { name: L("راب دجاج", "Chicken wrap", "Wrap au poulet"), description: L("مع خضار", "With vegetables", "Aux légumes"), price: 100 },
      { name: L("طبق فواكه", "Fruit cup", "Coup de fruits"), description: L("موسمية", "Seasonal", "De saison"), price: 60 },
    ]),
  ]),
};

/* ----------------------------------------------------------- restaurants */

const harbourGrill = {
  id: "harbour-grill",
  type: "restaurants",
  name: L("هاربر جريل", "Harbour Grill", "Harbour Grill"),
  description: L(
    "مأكولات بحرية وستيك مشوي مع إطلالة على الملاعب.",
    "Grilled seafood and steaks with a view of the courts.",
    "Poissons et viandes grillés avec vue sur les terrains."
  ),
  image: "/venue-images/harbour-grill.svg",
  workingHours: week("12:00", "23:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("main-dishes", L("أطباق رئيسية", "Main dishes", "Plats principaux"), [
      { name: L("سمك مشوي", "Grilled fish", "Poisson grillé"), description: L("بحجم كامل مع أرز", "Whole with rice", "Entier, avec riz"), price: 260 },
      { name: L("ستيك ريب آي", "Ribeye steak", "Côte de bœuf"), description: L("250 جرام", "250 g", "250 g"), price: 320 },
      { name: L("مشكل مشويات", "Mixed grill", "Mixte grillé"), description: L("لحم ودجاج وجمبري", "Meat, chicken and prawns", "Viande, poulet et crevettes"), price: 290 },
    ]),
    category("starters", L("مقبلات", "Starters", "Entrées"), [
      { name: L("حمّص", "Hummus", "Houmous"), description: L("مع زيت زيتون", "With olive oil", "À l'huile d'olive"), price: 55 },
      { name: L("كاليماري مقلي", "Fried calamari", "Calamars frits"), description: L("مقرمش", "Crispy", "Croustillant"), price: 110 },
      { name: L("سلطة خضراء", "Garden salad", "Salade verte"), description: L("خضار موسمية", "Seasonal vegetables", "Légumes de saison"), price: 65 },
    ]),
    category("drinks", L("مشروبات", "Drinks", "Boissons"), [
      { name: L("ليموناضة طازجة", "Fresh lemonade", "Limonade fraîche"), description: L("بحبة نعناع", "With mint", "À la menthe"), price: 45 },
      { name: L("شاي مثلج", "Iced tea", "Thé glacé"), description: L("بحبة ليمون", "With lemon", "Au citron"), price: 35 },
      { name: L("مياه معدنية", "Mineral water", "Eau minérale"), description: L("زجاجة 500 مل", "500 ml bottle", "Bouteille 50 cl"), price: 20 },
    ]),
  ]),
};

const zaatarCorner = {
  id: "zaatar-corner",
  type: "restaurants",
  name: L("زعتر كورنر", "Zaatar Corner", "Zaatar Corner"),
  description: L(
    "مناقيش وفلافل ومقبلات شامية طوال اليوم.",
    "Levantine manakeesh, falafel and mezze all day.",
    "Manaïch, falafel et mezze levantins toute la journée."
  ),
  image: "/venue-images/zaatar-corner.svg",
  workingHours: week("07:00", "23:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("manakeesh", L("مناقيش", "Manakeesh", "Manaïch"), [
      { name: L("مناقيش زعتر", "Zaatar manakeesh", "Manakish zaatar"), description: L("زعتر وزيت", "Zaatar and oil", "Zaatar et huile"), price: 30 },
      { name: L("مناقيش جبنة", "Cheese manakeesh", "Manakish fromage"), description: L("جبنة بيضاء", "White cheese", "Fromage blanc"), price: 40 },
      { name: L("لحم بعجين", "Lahem bi ajeen", "Lahm bi ajeen"), description: L("لحم مفروم وبهارات", "Spiced minced meat", "Viande hachée épicée"), price: 45 },
    ]),
    category("mezze", L("مقبلات", "Mezze", "Mezze"), [
      { name: L("طبق فلافل", "Falafel plate", "Assiette de falafel"), description: L("ست قطع مع طحينة", "Six pieces with tahini", "Six pièces au tahini"), price: 70 },
      { name: L("بابا غنوج", "Baba ghanoush", "Baba ghanoush"), description: L("باذنجان مشوي", "Roasted aubergine", "Aubergine rôtie"), price: 60 },
      { name: L("فتوش", "Fattoush", "Fattouche"), description: L("خبز محمّص ودبس رمان", "Toasted bread and pomegranate", "Pain grillé et grenade"), price: 65 },
    ]),
    category("drinks", L("مشروبات", "Drinks", "Boissons"), [
      { name: L("لبن", "Ayran", "Ayran"), description: L("بارد ومالح", "Cold and salted", "Froid et salé"), price: 30 },
      { name: L("شاي بالنعناع", "Fresh mint tea", "Thé à la menthe"), description: L("يحضّر عند الطلب", "Brewed to order", "Préparé à la demande"), price: 30 },
      { name: L("مشروب غازي", "Soft drink", "Soda"), description: L("علبة 330 مل", "330 ml can", "Canette 33 cl"), price: 25 },
    ]),
  ]),
};

const pastaAvenue = {
  id: "pasta-avenue",
  type: "restaurants",
  name: L("باستا أفينيو", "Pasta Avenue", "Pasta Avenue"),
  description: L(
    "معكرونة يدوية وبيتزا فرن حجر وتيرواميسو.",
    "Handmade pasta, wood-fired pizza and tiramisu.",
    "Pâtes fraîches, pizza au feu de bois et tiramisu."
  ),
  image: "/venue-images/pasta-avenue.svg",
  workingHours: week("12:00", "23:30"),
  manualOverride: "auto",
  menuCategories: menu([
    category("pasta", L("معكرونة", "Pasta", "Pâtes"), [
      { name: L("سباغيتي كاربونارا", "Spaghetti carbonara", "Spaghetti carbonara"), description: L("بيكون وصفار بيض", "Egg yolk and bacon", "Jaune d'œuf et bacon"), price: 180 },
      { name: L("بيني أرابياتا", "Penne arrabbiata", "Penne arrabbiata"), description: L("صوص طماطم حار", "Spicy tomato sauce", "Sauce tomate épicée"), price: 160 },
      { name: L("لازانيا", "Lasagna", "Lasagne"), description: L("طبقات لحم وجبن", "Meat and cheese layers", "Couches viande et fromage"), price: 195 },
    ]),
    category("pizza", L("بيتزا", "Pizza", "Pizza"), [
      { name: L("مارغريتا", "Margherita", "Margherita"), description: L("طماطم وموزاريلا", "Tomato and mozzarella", "Tomate et mozzarella"), price: 140 },
      { name: L("بيبروني", "Pepperoni", "Pepperoni"), description: L("سلامي حار", "Spicy salami", "Salami épicé"), price: 170 },
      { name: L("أربع أجبان", "Four cheese", "Quatre fromages"), description: L("جبن مخبوز", "Baked cheeses", "Fromages fondus"), price: 175 },
    ]),
    category("desserts", L("حلويات", "Desserts", "Desserts"), [
      { name: L("تيرواميسو", "Tiramisu", "Tiramisu"), description: L("قهوة وكاكاو", "Coffee and cocoa", "Café et cacao"), price: 95 },
      { name: L("بانا كوتا", "Panna cotta", "Panna cotta"), description: L("صوص فراولة", "Strawberry sauce", "Sauce fraise"), price: 80 },
      { name: L("جيلاتو", "Gelato", "Gelato"), description: L("كرة أو كرةان", "One or two scoops", "Une ou deux boules"), price: 60 },
    ]),
  ]),
};

const tokyoBowl = {
  id: "tokyo-bowl",
  type: "restaurants",
  name: L("طوكيو بول", "Tokyo Bowl", "Tokyo Bowl"),
  description: L(
    "أطباق رامن وسوشي وبوكى بخدمة سريعة.",
    "Ramen bowls, sushi rolls and poke in quick service.",
    "Ramen, rouleaux de sushi et poke en service rapide."
  ),
  image: "/venue-images/tokyo-bowl.svg",
  workingHours: week("12:00", "23:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("bowls", L("أطباق", "Bowls", "Bols"), [
      { name: L("رامن تونكوتسو", "Tonkotsu ramen", "Ramen tonkotsu"), description: L("مرق خنزير وبيض", "Pork broth and egg", "Bouillon porc et œuf"), price: 210 },
      { name: L("رامن دجاج", "Chicken ramen", "Ramen poulet"), description: L("مرق دجاج خفيف", "Light chicken broth", "Bouillon de poulet léger"), price: 190 },
      { name: L("بوكيه بول", "Poke bowl", "Bol poke"), description: L("سلمون وأرز و(avocado)", "Salmon, rice and avocado", "Saumon, riz et avocat"), price: 230 },
    ]),
    category("sushi", L("سوشي", "Sushi", "Sushi"), [
      { name: L("كاليفورنيا رول", "California roll", "California roll"), description: L("ثمان قطع", "Eight pieces", "Huit pièces"), price: 150 },
      { name: L("نيغيري سلمون", "Salmon nigiri", "Nigiri saumon"), description: L("قطعتان", "Two pieces", "Deux pièces"), price: 160 },
      { name: L("رول خضروات", "Vegetable roll", "Roulé légumes"), description: L("أفوكادو وخيار", "Avocado and cucumber", "Avocat et concombre"), price: 120 },
    ]),
    category("drinks", L("مشروبات", "Drinks", "Boissons"), [
      { name: L("شاي أخضر", "Green tea", "Thé vert"), description: L("ساخن أو بارد", "Hot or iced", "Chaud ou glacé"), price: 30 },
      { name: L("رامون", "Ramune", "Ramune"), description: L("مشروب غازي ياباني", "Japanese soda", "Soda japonais"), price: 45 },
      { name: L("مياه غازية", "Still water", "Eau plate"), description: L("زجاجة 500 مل", "500 ml bottle", "Bouteille 50 cl"), price: 20 },
    ]),
  ]),
};

/* ------------------------------------------------------------ sportswear */

const aceSports = {
  id: "ace-sports",
  type: "sportswear",
  name: L("إس سبورتس", "Ace Sports", "Ace Sports"),
  description: L(
    "مضارب وأحذية وتجهيزات تدريب لكل رياضات الملاعب.",
    "Rackets, shoes and training gear for every court sport.",
    "Raquettes, chaussures et équipements pour tous les sports de terrain."
  ),
  image: "/venue-images/ace-sports.svg",
  workingHours: week("10:00", "22:00"),
  manualOverride: "auto",
  menuCategories: menu([
    category("footwear", L("أحذية", "Footwear", "Chaussures"), [
      { name: L("حذاء ملاعب", "Court shoes", "Chaussures de court"), description: L("قبضة ممتازة", "Superior grip", "Adhérence supérieure"), price: 1200 },
      { name: L("حذاء جري", "Running shoes", "Chaussures de course"), description: L("خفيف ومسند", "Light and cushioned", "Léger et amorti"), price: 1450 },
      { name: L("حذاء داخلي", "Indoor trainers", "Chaussures intérieures"), description: L("لدّاية غير مخدشة", "Non-marking sole", "Semelle non marquante"), price: 950 },
    ]),
    category("apparel", L("ملابس", "Apparel", "Vêtements"), [
      { name: L("تيشيرت تدريب", "Training tee", "T-shirt d'entraînement"), description: L("قماش يمتص العرق", "Moisture-wicking", "Tissu respirant"), price: 450 },
      { name: L("شورت", "Shorts", "Short"), description: L("مريح وخفيف", "Comfortable and light", "Confortable et léger"), price: 380 },
      { name: L("جاكيت تراك", "Track jacket", "Veste de survêtement"), description: L("قريب للخارج", "Great for outdoors", "Idéal pour l'extérieur"), price: 890 },
    ]),
    category("accessories", L("إكسسوارات", "Accessories", "Accessoires"), [
      { name: L("شريط مضارب", "Grip tape", "Sur-grip"), description: L("لاصق وممتص", "Tacky and absorbent", "Adhésif et absorbant"), price: 120 },
      { name: L("جوارب رياضية", "Sports socks", "Chaussettes de sport"), description: L("زوج من ثلاثة", "Pack of three", "Lot de trois"), price: 150 },
      { name: L("حقيبة تدريب", "Duffel bag", "Sac de sport"), description: L("40 لتر", "40 litres", "40 litres"), price: 750, isAvailable: false },
    ]),
  ]),
};

const matchPoint = {
  id: "match-point",
  type: "sportswear",
  name: L("ماتش بوينت", "Match Point", "Match Point"),
  description: L(
    "متخصصو البادل والتنس مع خدمة شد الخيوط.",
    "Padel and tennis specialists with stringing service.",
    "Spécialiste du padel et du tennis avec service de cordage."
  ),
  image: "/venue-images/match-point.svg",
  workingHours: week("09:00", "21:30"),
  manualOverride: "auto",
  menuCategories: menu([
    category("rackets", L("مضارب", "Rackets", "Raquettes"), [
      { name: L("مضرب بادل", "Padel racket", "Raquette de padel"), description: L("شكل قطرة", "Teardrop shape", "Forme goutte"), price: 2600 },
      { name: L("مضرب تنس", "Tennis racket", "Raquette de tennis"), description: L("285 جرام", "285 g", "285 g"), price: 1900 },
      { name: L("مضرب أطفال", "Junior racket", "Raquette junior"), description: L("مقاس 26 بوصة", "26 inch", "26 pouces"), price: 950 },
    ]),
    category("apparel", L("ملابس", "Apparel", "Vêtements"), [
      { name: L("بولو", "Polo shirt", "Polo"), description: L("قطن مريح", "Comfortable cotton", "Coton confortable"), price: 620 },
      { name: L("تنورة رياضية", "Skirt", "Jupe"), description: L("مع شورت داخلي", "With built-in shorts", "Avec short intégré"), price: 540 },
      { name: L("جاكيت واقٍ", "Windbreaker", "Blouson anti-vent"), description: L("مقاوم للرياح", "Wind resistant", "Coupe-vent"), price: 1100 },
    ]),
    category("accessories", L("إكسسوارات", "Accessories", "Accessoires"), [
      { name: L("شريط خارجي", "Overgrip", "Sur-grip"), description: L("ثلاث قطع", "Pack of three", "Lot de trois"), price: 90 },
      { name: L("عبوة كرات", "Ball tube", "Boîte de balles"), description: L("ثلاث كرات", "Three balls", "Trois balles"), price: 180 },
      { name: L("سوار معصم", "Wristband", "Brassard"), description: L("قطعة واحدة", "Single piece", "Pièce unique"), price: 120 },
    ]),
  ]),
};

const urbanKicks = {
  id: "urban-kicks",
  type: "sportswear",
  name: L("أوربان كيكس", "Urban Kicks", "Urban Kicks"),
  description: L(
    "أحذية لايف ستايل وقطع ستريت وير أسبوعيًا.",
    "Lifestyle sneakers and streetwear drops every week.",
    "Sneakers lifestyle et pièces streetwear chaque semaine."
  ),
  image: "/venue-images/urban-kicks.svg",
  workingHours: week("11:00", "23:00"),
  manualOverride: "open",
  menuCategories: menu([
    category("sneakers", L("أحذية", "Sneakers", "Sneakers"), [
      { name: L("كلاسيك أبيض", "Classic white", "Classique blanc"), description: L("جلد كامل", "Full leather", "Cuir pleine fleur"), price: 1800 },
      { name: L("رَنَر أسود", "Runner black", "Runner noir"), description: L("نعل مريح", "Cushioned sole", "Semelle amortie"), price: 2100 },
      { name: L("كانفاس منخفض", "Canvas low", "Canvas bas"), description: L("خفيف للاستخدام اليومي", "Light everyday shoe", "Léger au quotidien"), price: 990 },
    ]),
    category("apparel", L("ملابس", "Apparel", "Vêtements"), [
      { name: L("هودي", "Hoodie", "Hoodie"), description: L("قطن ثقيل", "Heavyweight cotton", "Coton épais"), price: 1250 },
      { name: L("تيشيرت مطبوع", "Graphic tee", "T-shirt imprimé"), description: L("طباعة أمامية", "Front print", "Impression avant"), price: 480 },
      { name: L("بنطال كارجو", "Cargo pants", "Pantalon cargo"), description: L("جيوب جانبية", "Side pockets", "Poches latérales"), price: 990 },
    ]),
    category("accessories", L("إكسسوارات", "Accessories", "Accessoires"), [
      { name: L("كاب", "Cap", "Casquette"), description: L("قابل للتعديل", "Adjustable", "Réglable"), price: 350 },
      { name: L("شنطة ظهر", "Backpack", "Sac à dos"), description: L("مقسمة 20 لتر", "20 litre, divided", "20 litres, compartimenté"), price: 890 },
      { name: L("حزام", "Belt", "Ceinture"), description: L("جلد صناعي", "Faux leather", "Simili cuir"), price: 300 },
    ]),
  ]),
};

const proKit = {
  id: "pro-kit",
  type: "sportswear",
  name: L("برو كيت", "Pro Kit", "Pro Kit"),
  description: L(
    "أطقم الفرق وكرات المباريات وزي النادي حسب الطلب.",
    "Team kits, match balls and club uniforms made to order.",
    "Kits d'équipe, balles de match et maillots de club sur commande."
  ),
  image: "/venue-images/pro-kit.svg",
  workingHours: week("09:00", "20:00", [5]),
  manualOverride: "auto",
  menuCategories: menu([
    category("equipment", L("معدات", "Equipment", "Équipement"), [
      { name: L("كرة مباراة", "Match ball", "Balle de match"), description: L("مقاس رسمي", "Official size", "Taille officielle"), price: 750 },
      { name: L("أقماع تدريب", "Training cones", "Cônes d'entraînement"), description: L("ستة قطع", "Set of six", "Lot de six"), price: 320 },
      { name: L("سلم تمارين", "Agility ladder", "Échelle d'agilité"), description: L("12 مدرج", "12 rungs", "12 barreaux"), price: 480 },
    ]),
    category("apparel", L("ملابس", "Apparel", "Vêtements"), [
      { name: L("قميص فريق", "Team jersey", "Maillot d'équipe"), description: L("مطبوع بالاسم", "Name printed", "Prénom imprimé"), price: 850 },
      { name: L("شورت فريق", "Team shorts", "Short d'équipe"), description: L("مطابق للقميص", "Matches the jersey", "Assorti au maillot"), price: 520 },
      { name: L("هودي النادي", "Club hoodie", "Hoodie du club"), description: L("مع شعار النادي", "With club logo", "Avec le logo du club"), price: 1150 },
    ]),
    category("custom", L("تخصيص", "Custom", "Personnalisation"), [
      { name: L("طباعة مخصصة", "Custom printing", "Impression sur mesure"), description: L("لقطعة واحدة", "Per item", "Par article"), price: 250 },
      { name: L("طبقة اسم ورقم", "Name & number set", "Prénom et numéro"), description: L("طقم كامل", "Full set", "Jeu complet"), price: 150 },
      { name: L("حقيبة طقم", "Kit bag", "Sac de kit"), description: L("سعة كبيرة", "Large capacity", "Grande capacité"), price: 690 },
    ]),
  ]),
};

export const seedVenues = [
  beanCorner,
  mokaHouse,
  nileBrew,
  dailyGrind,
  harbourGrill,
  zaatarCorner,
  pastaAvenue,
  tokyoBowl,
  aceSports,
  matchPoint,
  urbanKicks,
  proKit,
];

export default seedVenues;
