"""Hand-curated Rare Orbit prompts: precise sets that Wikidata can't express cleanly.

Each answer is [name, alias, alias, ...]. Answers are listed from most to least commonly given; the builder turns
that order into prior shares.
"""

CURATED = [
    # ---- Space ------------------------------------------------------------------------------------------------
    {"id": "planets", "text": "Name a planet in our Solar System", "category": "Space", "answers": [
        ["Earth"], ["Mars"], ["Jupiter"], ["Saturn"], ["Venus"], ["Mercury"], ["Neptune"], ["Uranus"]]},
    {"id": "dwarf-planets", "text": "Name a dwarf planet", "category": "Space", "answers": [
        ["Pluto"], ["Ceres"], ["Eris"], ["Makemake"], ["Haumea"], ["Sedna"], ["Quaoar"], ["Gonggong"], ["Orcus"]]},
    {"id": "atmosphere-layers", "text": "Name a layer of Earth's atmosphere", "category": "Space", "answers": [
        ["Troposphere"], ["Stratosphere"], ["Ozone layer", "ozone"], ["Mesosphere"], ["Thermosphere"], ["Exosphere"],
        ["Ionosphere"], ["Magnetosphere"], ["Tropopause"], ["Stratopause"], ["Mesopause"], ["Thermopause"]]},
    {"id": "cloud-types", "text": "Name a type of cloud", "category": "Space", "answers": [
        ["Cumulus"], ["Cirrus"], ["Stratus"], ["Cumulonimbus", "thundercloud"], ["Nimbus"], ["Nimbostratus"],
        ["Cirrostratus"], ["Altocumulus"], ["Altostratus"], ["Cirrocumulus"], ["Stratocumulus"], ["Lenticular", "lenticular cloud"],
        ["Mammatus"], ["Noctilucent", "noctilucent cloud"], ["Nacreous", "mother of pearl cloud"], ["Contrail"], ["Fog"]]},
    {"id": "moon-phases", "text": "Name a phase of the Moon", "category": "Space", "answers": [
        ["Full moon", "full"], ["New moon", "new"], ["Crescent", "crescent moon"], ["Half moon", "half"],
        ["Waxing crescent"], ["Waning crescent"], ["First quarter"], ["Last quarter", "third quarter"],
        ["Waxing gibbous"], ["Waning gibbous"], ["Gibbous"]]},
    {"id": "space-shuttles", "text": "Name a Space Shuttle orbiter", "category": "Space", "answers": [
        ["Challenger"], ["Columbia"], ["Discovery"], ["Atlantis"], ["Endeavour", "Endeavor"], ["Enterprise"], ["Buran"]]},
    {"id": "mars-rovers", "text": "Name a Mars rover", "category": "Space", "answers": [
        ["Curiosity"], ["Perseverance", "Percy"], ["Opportunity", "Oppy"], ["Spirit"], ["Sojourner"], ["Zhurong"],
        ["Ingenuity"], ["Rosalind Franklin", "ExoMars rover"]]},
    {"id": "space-stations", "text": "Name a space station", "category": "Space", "answers": [
        ["International Space Station", "ISS"], ["Mir"], ["Skylab"], ["Tiangong", "Tiangong space station"],
        ["Tiangong-1"], ["Tiangong-2"], ["Salyut 1"], ["Salyut 6"], ["Salyut 7"], ["Gateway", "Lunar Gateway"],
        ["Bharatiya Antariksh Station"], ["Axiom Station"]]},
    {"id": "moonwalkers", "text": "Name someone who has walked on the Moon", "category": "Space", "answers": [
        ["Neil Armstrong", "Armstrong"], ["Buzz Aldrin", "Aldrin", "Edwin Aldrin"], ["Alan Shepard", "Shepard"],
        ["Eugene Cernan", "Cernan", "Gene Cernan"], ["Pete Conrad", "Conrad", "Charles Conrad"], ["Alan Bean", "Bean"],
        ["John Young", "Young"], ["Harrison Schmitt", "Schmitt", "Jack Schmitt"], ["Edgar Mitchell", "Mitchell"],
        ["David Scott", "Scott"], ["James Irwin", "Irwin", "Jim Irwin"], ["Charles Duke", "Duke", "Charlie Duke"]]},
    {"id": "apollo-missions", "text": "Name a crewed Apollo mission", "category": "Space", "answers": [
        ["Apollo 11"], ["Apollo 13"], ["Apollo 8"], ["Apollo 17"], ["Apollo 12"], ["Apollo 1"], ["Apollo 14"],
        ["Apollo 15"], ["Apollo 16"], ["Apollo 10"], ["Apollo 9"], ["Apollo 7"]]},
    {"id": "isro-missions", "text": "Name an ISRO (Indian space) mission", "category": "Space", "answers": [
        ["Chandrayaan-3", "Chandrayaan 3"], ["Mangalyaan", "Mars Orbiter Mission", "MOM"], ["Chandrayaan-1", "Chandrayaan 1"],
        ["Chandrayaan-2", "Chandrayaan 2"], ["Aditya-L1", "Aditya L1"], ["Gaganyaan"], ["AstroSat"], ["Aryabhata"],
        ["Pragyan"], ["Vikram", "Vikram lander"], ["XPoSat"], ["SPADEX", "SpaDeX"], ["NISAR"], ["Rohini"]]},
    {"id": "planet-features", "text": "Name a famous feature on another planet or moon", "category": "Space", "answers": [
        ["Olympus Mons"], ["Great Red Spot"], ["Valles Marineris"], ["Sea of Tranquility", "Mare Tranquillitatis"],
        ["Tycho", "Tycho crater"], ["Copernicus", "Copernicus crater"], ["Maxwell Montes"], ["Tharsis"],
        ["Hellas Planitia", "Hellas Basin"], ["Gale Crater"], ["Jezero Crater"], ["Sputnik Planitia", "Pluto's heart"],
        ["Tombaugh Regio"], ["Enceladus tiger stripes", "tiger stripes"], ["Caloris Basin"], ["Hexagon", "Saturn's hexagon"],
        ["Aitken Basin", "South Pole Aitken basin"], ["Ocean of Storms", "Oceanus Procellarum"]]},
    # ---- Science ----------------------------------------------------------------------------------------------
    {"id": "noble-gases", "text": "Name a noble gas", "category": "Science", "answers": [
        ["Helium"], ["Neon"], ["Argon"], ["Xenon"], ["Krypton"], ["Radon"], ["Oganesson"]]},
    {"id": "blood-types", "text": "Name a blood type (with its Rh sign)", "category": "Science", "answers": [
        ["O positive", "O pos", "O plus"], ["A positive", "A pos", "A plus"], ["B positive", "B pos", "B plus"],
        ["O negative", "O neg", "O minus"], ["AB positive", "AB pos", "AB plus"], ["A negative", "A neg", "A minus"],
        ["B negative", "B neg", "B minus"], ["AB negative", "AB neg", "AB minus"]]},
    {"id": "bones", "text": "Name a bone in the human body", "category": "Science", "answers": [
        ["Femur", "thigh bone"], ["Skull", "cranium"], ["Rib", "ribs"], ["Tibia", "shin bone"], ["Humerus"], ["Spine", "backbone", "vertebra", "vertebrae"],
        ["Pelvis", "hip bone"], ["Clavicle", "collarbone"], ["Fibula"], ["Radius"], ["Ulna"], ["Patella", "kneecap"],
        ["Sternum", "breastbone"], ["Scapula", "shoulder blade"], ["Mandible", "jawbone", "jaw"], ["Coccyx", "tailbone"],
        ["Phalanges", "phalanx"], ["Sacrum"], ["Maxilla"], ["Metacarpals", "metacarpal"], ["Metatarsals", "metatarsal"],
        ["Stapes", "stirrup"], ["Incus", "anvil"], ["Malleus", "hammer"], ["Carpals", "carpal"], ["Tarsals", "tarsal"],
        ["Hyoid"], ["Calcaneus", "heel bone"], ["Talus", "ankle bone"], ["Ilium"], ["Ischium"], ["Pubis"],
        ["Zygomatic", "cheekbone"], ["Frontal bone"], ["Parietal bone"], ["Temporal bone"], ["Occipital bone"],
        ["Sphenoid"], ["Ethmoid"], ["Nasal bone"], ["Lacrimal bone"], ["Vomer"], ["Atlas"], ["Axis"], ["Scaphoid"],
        ["Lunate"], ["Pisiform"], ["Hamate"], ["Capitate"], ["Trapezium"], ["Cuboid"], ["Navicular"], ["Cuneiform"]]},
    {"id": "organs", "text": "Name an organ of the human body", "category": "Science", "answers": [
        ["Heart"], ["Brain"], ["Lungs", "lung"], ["Liver"], ["Kidney", "kidneys"], ["Stomach"], ["Skin"],
        ["Intestines", "intestine", "bowel", "gut"], ["Pancreas"], ["Spleen"], ["Bladder", "urinary bladder"], ["Gallbladder"],
        ["Appendix"], ["Eye", "eyes"], ["Small intestine"], ["Large intestine", "colon"], ["Thyroid"], ["Tongue"],
        ["Oesophagus", "esophagus", "gullet"], ["Uterus", "womb"], ["Ovary", "ovaries"], ["Prostate"], ["Larynx", "voice box"],
        ["Trachea", "windpipe"], ["Adrenal gland", "adrenal glands"], ["Thymus"], ["Pituitary gland", "pituitary"],
        ["Tonsils", "tonsil"], ["Diaphragm"], ["Ear", "ears"], ["Nose"], ["Placenta"], ["Pineal gland"]]},
    {"id": "si-units", "text": "Name a unit of measurement", "category": "Science", "answers": [
        ["Metre", "meter", "m"], ["Kilogram", "kg"], ["Second"], ["Centimetre", "centimeter", "cm"], ["Inch", "inches"],
        ["Kilometre", "kilometer", "km"], ["Foot", "feet"], ["Mile", "miles"], ["Litre", "liter"], ["Gram"], ["Pound", "lb"],
        ["Millimetre", "millimeter", "mm"], ["Ounce", "oz"], ["Yard"], ["Gallon"], ["Ton", "tonne"], ["Kelvin"],
        ["Ampere", "amp"], ["Watt"], ["Volt"], ["Newton"], ["Joule"], ["Celsius", "degree Celsius"], ["Fahrenheit"],
        ["Mole"], ["Candela"], ["Hertz"], ["Pascal"], ["Ohm"], ["Pint"], ["Calorie"], ["Light-year", "light year"],
        ["Acre"], ["Hectare"], ["Byte"], ["Decibel"], ["Coulomb"], ["Tesla"], ["Knot"], ["Parsec"],
        ["Astronomical unit", "AU"], ["Horsepower"], ["Fathom"], ["Furlong"], ["Stone"], ["Carat"], ["Bar"],
        ["Lumen"], ["Lux"], ["Farad"], ["Henry"], ["Weber"], ["Becquerel"], ["Sievert"], ["Radian"]]},
    {"id": "shapes", "text": "Name a geometric shape", "category": "Science", "answers": [
        ["Circle"], ["Square"], ["Triangle"], ["Rectangle"], ["Pentagon"], ["Hexagon"], ["Octagon"], ["Oval"],
        ["Star"], ["Diamond"], ["Rhombus"], ["Trapezium", "trapezoid"], ["Parallelogram"], ["Ellipse"], ["Cube"],
        ["Sphere"], ["Pyramid"], ["Cylinder"], ["Cone"], ["Heptagon"], ["Decagon"], ["Nonagon"], ["Prism"],
        ["Semicircle"], ["Crescent"], ["Kite"], ["Cuboid"], ["Tetrahedron"], ["Octahedron"], ["Dodecahedron"],
        ["Icosahedron"], ["Torus"], ["Dodecagon"], ["Hendecagon"]]},
    # ---- Everyday and culture --------------------------------------------------------------------------------
    {"id": "zodiac", "text": "Name a sign of the zodiac", "category": "Culture", "answers": [
        ["Leo"], ["Aries"], ["Scorpio"], ["Gemini"], ["Virgo"], ["Taurus"], ["Cancer"], ["Libra"], ["Pisces"],
        ["Sagittarius"], ["Capricorn"], ["Aquarius"]]},
    {"id": "greek-letters", "text": "Name a letter of the Greek alphabet", "category": "Culture", "answers": [
        ["Alpha"], ["Beta"], ["Omega"], ["Delta"], ["Gamma"], ["Pi"], ["Sigma"], ["Theta"], ["Lambda"], ["Epsilon"],
        ["Mu"], ["Zeta"], ["Phi"], ["Psi"], ["Eta"], ["Iota"], ["Kappa"], ["Omicron"], ["Rho"], ["Tau"], ["Chi"],
        ["Xi"], ["Nu"], ["Upsilon"]]},
    {"id": "nato-alphabet", "text": "Name a word from the NATO phonetic alphabet", "category": "Culture", "answers": [
        ["Alpha", "alfa"], ["Bravo"], ["Charlie"], ["Delta"], ["Tango"], ["Echo"], ["Foxtrot"], ["Zulu"], ["Romeo"],
        ["Victor"], ["Oscar"], ["Golf"], ["Hotel"], ["Sierra"], ["Juliet", "juliett"], ["Kilo"], ["Lima"], ["Mike"],
        ["November"], ["Papa"], ["Quebec"], ["India"], ["Uniform"], ["Whiskey", "whisky"], ["X-ray", "xray"], ["Yankee"]]},
    {"id": "colours", "text": "Name a colour", "category": "Culture", "answers": [
        ["Red"], ["Blue"], ["Green"], ["Yellow"], ["Purple"], ["Orange"], ["Pink"], ["Black"], ["White"], ["Brown"],
        ["Grey", "gray"], ["Violet"], ["Turquoise"], ["Indigo"], ["Magenta"], ["Cyan"], ["Maroon"], ["Gold"], ["Silver"],
        ["Teal"], ["Navy", "navy blue"], ["Beige"], ["Lavender"], ["Crimson"], ["Scarlet"], ["Lime"], ["Olive"],
        ["Coral"], ["Ivory"], ["Khaki"], ["Burgundy"], ["Mauve"], ["Amber"], ["Peach"], ["Cream"], ["Ochre", "ocher"],
        ["Charcoal"], ["Emerald"], ["Aquamarine"], ["Vermilion"], ["Chartreuse"], ["Fuchsia"], ["Taupe"], ["Sepia"],
        ["Cerulean"], ["Periwinkle"], ["Puce"], ["Mustard"], ["Saffron"], ["Cobalt"]]},
    {"id": "continents", "text": "Name a continent", "category": "Geography", "answers": [
        ["Asia"], ["Africa"], ["Europe"], ["North America"], ["South America"], ["Australia", "Oceania"], ["Antarctica"]]},
    {"id": "oceans", "text": "Name an ocean", "category": "Geography", "answers": [
        ["Pacific", "Pacific Ocean"], ["Atlantic", "Atlantic Ocean"], ["Indian", "Indian Ocean"],
        ["Arctic", "Arctic Ocean"], ["Southern", "Southern Ocean", "Antarctic Ocean"]]},
    {"id": "ancient-wonders", "text": "Name one of the Seven Wonders of the Ancient World", "category": "History", "answers": [
        ["Great Pyramid of Giza", "pyramids", "pyramid of giza", "great pyramid"], ["Hanging Gardens of Babylon", "hanging gardens"],
        ["Colossus of Rhodes", "colossus"], ["Lighthouse of Alexandria", "pharos", "pharos of alexandria"],
        ["Temple of Artemis", "temple of artemis at ephesus"], ["Statue of Zeus at Olympia", "statue of zeus"],
        ["Mausoleum at Halicarnassus", "mausoleum of halicarnassus"]]},
    {"id": "chess-pieces", "text": "Name a chess piece", "category": "Culture", "answers": [
        ["Queen"], ["King"], ["Knight", "horse"], ["Bishop"], ["Rook", "castle"], ["Pawn"]]},
    {"id": "harry-potter-books", "text": "Name a Harry Potter book (the part after \"Harry Potter and the\")", "category": "Culture", "answers": [
        ["Philosopher's Stone", "Sorcerer's Stone"], ["Deathly Hallows"], ["Chamber of Secrets"], ["Prisoner of Azkaban"],
        ["Goblet of Fire"], ["Half-Blood Prince"], ["Order of the Phoenix"]]},
    {"id": "olympic-cities-winter", "text": "Name a city that has hosted the Winter Olympics", "category": "Sport", "answers": [
        ["Vancouver"], ["Sochi"], ["Beijing"], ["Salt Lake City"], ["Turin", "Torino"], ["PyeongChang"], ["Nagano"],
        ["Lillehammer"], ["Calgary"], ["Sarajevo"], ["Lake Placid"], ["Innsbruck"], ["Albertville"], ["Grenoble"],
        ["Sapporo"], ["St. Moritz", "St Moritz", "Saint Moritz"], ["Squaw Valley"], ["Oslo"], ["Cortina d'Ampezzo", "Cortina"],
        ["Chamonix"], ["Garmisch-Partenkirchen"], ["Milan", "Milano"]]},
    {"id": "fifa-winners", "text": "Name a country that has won the men's FIFA World Cup", "category": "Sport", "answers": [
        ["Brazil"], ["Argentina"], ["Germany", "West Germany"], ["France"], ["Italy"], ["Spain"], ["England"], ["Uruguay"]]},
    {"id": "cricket-world-cup", "text": "Name a country that has won the men's Cricket World Cup (ODI)", "category": "Sport", "answers": [
        ["India"], ["Australia"], ["West Indies", "Windies"], ["England"], ["Pakistan"], ["Sri Lanka"]]},
    {"id": "grand-slams", "text": "Name a tennis Grand Slam tournament", "category": "Sport", "answers": [
        ["Wimbledon"], ["US Open"], ["French Open", "Roland Garros"], ["Australian Open"]]},
]
