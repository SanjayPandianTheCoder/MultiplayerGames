"""Builds the Rare Orbit prompt file from Wikidata plus a few hand-curated sets.

Each prompt is an open category with a closed set of correct answers ("Name a country in Africa"). Answers come
with English aliases (alternative names, and surnames for people) and a prior share: how many players are
expected to give that answer. Priors follow a Zipf curve over fame rank, where fame is the number of Wikipedia
language editions covering the item. The live game blends these priors with real answer counts.

Usage:  python tools/rare-orbit/build_prompts.py [--refresh] [--cache DIR] [--only SOURCE]

Writes backend/GameArena.Games/Data/rare-orbit-prompts.json. Query results are cached (default: the system
temp directory), so reruns are quick; --refresh fetches everything again. Wikidata content is CC0.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from curated import CURATED
from curated_more import MORE

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "backend" / "GameArena.Games" / "Data" / "rare-orbit-prompts.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "GameArenaContentBuilder/1.0 (offline trivia prompt builder)"
ZIPF = 1.2
MIN_ANSWERS, MAX_ANSWERS = 5, 600
MAX_ALIASES = 12

CONTINENTS = {
    "africa": ["Q15"], "europe": ["Q46"], "asia": ["Q48"], "north-america": ["Q49"],
    "south-america": ["Q18"], "oceania": ["Q55643", "Q538"], "americas": ["Q49", "Q18"],
}

# ---------------------------------------------------------------------------------------------------------------
# Sources: a SPARQL pattern binding ?item (and optionally ?grp for slicing), a fame threshold and the answer kind.
# "person" answers also accept the surname. Uncertain classes are matched by English label instead of id.
# ---------------------------------------------------------------------------------------------------------------


def cls(label: str, prop: str = "wdt:P31") -> str:
    """?item is an instance (or subclass, via prop) of the class with this exact English label."""
    var = "?c" + hashlib.md5(label.encode()).hexdigest()[:6]
    return f'{var} rdfs:label "{label}"@en. ?item {prop} {var}.'


def occupation(qid: str) -> str:
    return f"?item wdt:P106 wd:{qid}; wdt:P31 wd:Q5."


def quantity(prop: str, minimum: float) -> str:
    """A quantity normalised to SI units (metres, square metres), so feet and miles don't slip past a threshold."""
    return f"?item p:{prop}/psn:{prop}/wikibase:quantityAmount ?q. FILTER(?q >= {minimum})"


def made_by(company: str) -> str:
    """Feature films (not shorts) whose production company has this English label."""
    return (f'?co rdfs:label "{company}"@en. ?item wdt:P272 ?co; wdt:P31/wdt:P279* wd:Q11424. '
            "FILTER NOT EXISTS { ?item wdt:P31/wdt:P279* wd:Q24862 }")


def held(qid: str) -> str:
    return f"?item wdt:P39 wd:{qid}; wdt:P31 wd:Q5."


def award(qid: str) -> str:
    return f"?item wdt:P166 wd:{qid}."


def league(label: str) -> str:
    return f'?lg rdfs:label "{label}"@en. ?item wdt:P118 ?lg.'


def dish(country: str) -> str:
    return f"?item wdt:P31/wdt:P279* wd:Q746549; wdt:P495 wd:{country}."


SOVEREIGN = "?item wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?item wdt:P576 [] }"
NOT_COUNTRY = "FILTER NOT EXISTS { ?item wdt:P31 wd:Q3624078 }"
TEAM = "?item wdt:P31/wdt:P279* wd:Q12973014."
# "keyword": people whose English description doesn't mention it (polymaths, politicians who once did the job)
# still count as correct but rank lower. "taxon": prefer the English common name over the scientific label.
SOURCES: dict[str, dict] = {
    # Geography
    "countries": {"pattern": SOVEREIGN + " OPTIONAL { ?item wdt:P30 ?grp }", "min": 0},
    "capitals": {"pattern": "?country wdt:P31 wd:Q3624078; wdt:P36 ?item. FILTER NOT EXISTS { ?country wdt:P576 [] } "
                 "OPTIONAL { ?country wdt:P30 ?grp }", "min": 0},
    "us-states": {"pattern": "?item wdt:P31 wd:Q35657.", "min": 0},
    "us-capitals": {"pattern": "?s wdt:P31 wd:Q35657; wdt:P36 ?item.", "min": 0},
    "indian-states": {"pattern": "?item wdt:P31 wd:Q12443800.", "min": 0},
    "indian-capitals": {"pattern": "?s wdt:P31 wd:Q12443800; wdt:P36 ?item.", "min": 0},
    "canadian-provinces": {"pattern": "?item wdt:P31 ?t. VALUES ?t { wd:Q11828004 wd:Q9357527 }", "min": 0},
    "australian-states": {"pattern": "?item wdt:P31 wd:Q5852411.", "min": 0},
    "million-cities": {"pattern": "?item wdt:P1082 ?pop. FILTER(?pop >= 1000000) ?item wdt:P31/wdt:P279* wd:Q515; wdt:P17 ?country. "
                       + NOT_COUNTRY + " OPTIONAL { ?country wdt:P30 ?grp }", "min": 20},
    "rivers": {"pattern": "?item wdt:P31 wd:Q4022. " + quantity("P2043", 1_500_000) + " OPTIONAL { ?item wdt:P30 ?grp }", "min": 10},
    "eight-thousanders": {"pattern": "?item wdt:P31 wd:Q8502. " + quantity("P2044", 8000), "min": 0},
    "seven-thousanders": {"pattern": "?item wdt:P31 wd:Q8502. " + quantity("P2044", 7000), "min": 12},
    "volcanoes": {"pattern": "?item wdt:P31/wdt:P279* wd:Q8072.", "min": 30},
    "islands": {"pattern": "?item wdt:P31/wdt:P279* wd:Q23442. " + quantity("P2046", 2e10) + " " + NOT_COUNTRY, "min": 10},
    "lakes": {"pattern": "?item wdt:P31/wdt:P279* wd:Q23397. " + quantity("P2046", 2.5e9), "min": 10},
    "deserts": {"pattern": "?item wdt:P31/wdt:P279* wd:Q8514.", "min": 20},
    "seas": {"pattern": "?item wdt:P31 wd:Q165.", "min": 25},
    "languages": {"pattern": "?item wdt:P31 wd:Q1288568.", "min": 90},
    "currencies": {"pattern": "?item wdt:P31 wd:Q8142. FILTER NOT EXISTS { ?item wdt:P582 [] }", "min": 35},
    "national-parks": {"pattern": "?item wdt:P31 wd:Q46169.", "min": 25},
    "skyscrapers": {"pattern": "?item wdt:P31/wdt:P279* wd:Q11303. " + quantity("P2048", 300), "min": 15},
    # Space
    "moons": {"pattern": "?item wdt:P31/wdt:P279* wd:Q2537. OPTIONAL { ?item wdt:P397 ?grp }", "min": 8},
    "constellations": {"pattern": "?item wdt:P31 wd:Q8928.", "min": 0},
    "space-probes": {"pattern": "?item wdt:P31/wdt:P279* wd:Q26529.", "min": 25},
    "space-telescopes": {"pattern": "?item wdt:P31/wdt:P279* wd:Q148578.", "min": 12},
    "astronauts": {"pattern": occupation("Q11631"), "min": 30, "kind": "person", "keyword": "astronaut|cosmonaut|taikonaut|spaceflight"},
    "comets": {"pattern": "?item wdt:P31/wdt:P279* wd:Q3559.", "min": 20},
    "space-agencies": {"pattern": "?item wdt:P31/wdt:P279* wd:Q2133344.", "min": 15},
    "rockets": {"pattern": "?item wdt:P31/wdt:P279* wd:Q41291.", "min": 20},
    "astronomers": {"pattern": occupation("Q11063"), "min": 60, "kind": "person", "keyword": "astronomer|astrophysicist|cosmologist"},
    "asteroids": {"pattern": "?item wdt:P31/wdt:P279* wd:Q3863.", "min": 30},
    # Science
    "elements": {"pattern": "?item wdt:P31 wd:Q11344.", "min": 0},
    "minerals": {"pattern": "?item wdt:P31 wd:Q12089225.", "min": 30},
    "gemstones": {"pattern": "?item wdt:P31|wdt:P279 wd:Q83437.", "min": 15},
    "physicists": {"pattern": occupation("Q169470"), "min": 70, "kind": "person", "keyword": "physicist"},
    "chemists": {"pattern": occupation("Q593644"), "min": 60, "kind": "person", "keyword": "chemist"},
    "mathematicians": {"pattern": occupation("Q170790"), "min": 70, "kind": "person", "keyword": "mathematician"},
    "inventors": {"pattern": occupation("Q205375"), "min": 60, "kind": "person", "keyword": "inventor|engineer"},
    "biologists": {"pattern": occupation("Q864503"), "min": 50, "kind": "person",
                   "keyword": "biologist|naturalist|geneticist|zoologist|botanist|microbiologist|ecologist|primatologist"},
    "nobel-physics": {"pattern": award("Q38104"), "min": 45, "kind": "person"},
    "nobel-chemistry": {"pattern": award("Q44585"), "min": 45, "kind": "person"},
    "nobel-literature": {"pattern": award("Q37922"), "min": 50, "kind": "person"},
    "nobel-peace": {"pattern": award("Q35637"), "min": 50},
    "diseases": {"pattern": "?item wdt:P31 wd:Q12136.", "min": 90},
    # Nature
    "dog-breeds": {"pattern": "?item wdt:P31 wd:Q39367.", "min": 18},
    "cat-breeds": {"pattern": "?item wdt:P31 wd:Q43577.", "min": 12},
    "horse-breeds": {"pattern": "?item wdt:P31 wd:Q1160573.", "min": 18},
    "mammals": {"pattern": "?item wdt:P105 wd:Q7432; wdt:P171+ wd:Q7377. ?item wikibase:sitelinks ?l0. FILTER(?l0 >= 70)",
                "min": 70, "taxon": True},
    "birds": {"pattern": "?item wdt:P105 wd:Q7432; wdt:P171+ wd:Q5113. ?item wikibase:sitelinks ?l0. FILTER(?l0 >= 70)",
              "min": 70, "taxon": True},
    # Food and drink
    "cheeses": {"pattern": "?item wdt:P31|wdt:P279 wd:Q10943.", "min": 15},
    "pasta": {"pattern": "?item wdt:P31|wdt:P279 wd:Q178.", "min": 12},
    "breads": {"pattern": "?item wdt:P31|wdt:P279 wd:Q7802.", "min": 20},
    "cocktails": {"pattern": "?item wdt:P31/wdt:P279* wd:Q134768.", "min": 15},
    "fruits": {"pattern": "?item wdt:P279 wd:Q3314483.", "min": 25, "taxon": True},
    "vegetables": {"pattern": "?item wdt:P279|wdt:P31 wd:Q11004.", "min": 25, "taxon": True},
    "spices": {"pattern": "?item wdt:P31|wdt:P279 wd:Q42527.", "min": 25, "taxon": True},
    "herbs": {"pattern": "?item wdt:P31|wdt:P279 wd:Q207123.", "min": 25, "taxon": True},
    "desserts": {"pattern": "?item wdt:P31|wdt:P279 wd:Q182940.", "min": 20},
    "cakes": {"pattern": "?item wdt:P31|wdt:P279 wd:Q13276.", "min": 15},
    "indian-dishes": {"pattern": dish("Q668"), "min": 8},
    "italian-dishes": {"pattern": dish("Q38"), "min": 12},
    "japanese-dishes": {"pattern": dish("Q17"), "min": 12},
    "mexican-dishes": {"pattern": dish("Q96"), "min": 10},
    "chinese-dishes": {"pattern": dish("Q148"), "min": 10},
    "french-dishes": {"pattern": dish("Q142"), "min": 12},
    "fast-food": {"pattern": "?item wdt:P31/wdt:P279* wd:Q1751429.", "min": 15},
    "teas": {"pattern": "?item wdt:P31|wdt:P279 wd:Q6097.", "min": 12},
    "coffee-drinks": {"pattern": "?item wdt:P279 wd:Q8486.", "min": 12},
    "beers": {"pattern": "?item wdt:P31/wdt:P279* wd:Q44.", "min": 25},
    # Culture and mythology
    "greek-gods": {"pattern": cls("Greek deity"), "min": 20},
    "roman-gods": {"pattern": cls("Roman deity"), "min": 15},
    "norse-gods": {"pattern": "{ " + cls("Norse deity") + " } UNION { " + cls("Æsir") + " }", "min": 12},
    "hindu-gods": {"pattern": cls("Hindu deity"), "min": 15},
    "painters": {"pattern": occupation("Q1028181"), "min": 70, "kind": "person", "keyword": "painter|artist"},
    "composers": {"pattern": occupation("Q36834"), "min": 70, "kind": "person", "keyword": "composer"},
    "novelists": {"pattern": occupation("Q6625963"), "min": 80, "kind": "person", "keyword": "novelist|writer|author"},
    "poets": {"pattern": occupation("Q49757"), "min": 80, "kind": "person", "keyword": "poet"},
    "philosophers": {"pattern": occupation("Q4964182"), "min": 80, "kind": "person", "keyword": "philosopher"},
    "music-genres": {"pattern": "?item wdt:P31 wd:Q188451.", "min": 45},
    "dances": {"pattern": "?item wdt:P31|wdt:P279 wd:Q11639.", "min": 20},
    "board-games": {"pattern": "?item wdt:P31 wd:Q131436.", "min": 20},
    "card-games": {"pattern": "?item wdt:P31 wd:Q142714.", "min": 15},
    "martial-arts": {"pattern": "?item wdt:P31|wdt:P279 wd:Q11417.", "min": 25},
    "religions": {"pattern": "?item wdt:P31 wd:Q9174.", "min": 40},
    "museums": {"pattern": "?item wdt:P31/wdt:P279* wd:Q33506.", "min": 70},
    # Screen and music
    "best-picture": {"pattern": award("Q102427") + " ?item wdt:P31/wdt:P279* wd:Q11424.", "min": 0},
    "pixar": {"pattern": made_by("Pixar"), "min": 0},
    "disney-animation": {"pattern": made_by("Walt Disney Animation Studios"), "min": 10},
    "ghibli": {"pattern": made_by("Studio Ghibli"), "min": 5},
    "film-directors": {"pattern": occupation("Q2526255"), "min": 70, "kind": "person", "keyword": "director|filmmaker"},
    "film-actors": {"pattern": occupation("Q10800557"), "min": 90, "kind": "person", "keyword": "actor|actress"},
    "bands": {"pattern": "?item wdt:P31 wd:Q5741069.", "min": 40},
    "beatles-songs": {"pattern": "?item wdt:P175 wd:Q1299; wdt:P31 ?t. VALUES ?t { wd:Q7366 wd:Q134556 wd:Q105543609 }", "min": 10},
    "marvel": {"pattern": '?u rdfs:label "Marvel Universe"@en. ?item wdt:P1080 ?u.', "min": 25},
    "dc": {"pattern": "?item wdt:P1080 wd:Q1152150.", "min": 25},
    "video-games": {"pattern": "?item wdt:P31 wd:Q7889.", "min": 40},
    "consoles": {"pattern": '?cc rdfs:label ?cl. VALUES ?cl { "home video game console"@en "handheld game console"@en "video game console"@en } '
                 "?item wdt:P31 ?cc.", "min": 20},
    "bollywood-actors": {"pattern": "?item wdt:P106 wd:Q10800557; wdt:P27 wd:Q668; wdt:P31 wd:Q5.", "min": 30, "kind": "person",
                         "keyword": "actor|actress"},
    "sitcoms": {"pattern": "?item wdt:P31 wd:Q5398426; wdt:P136 wd:Q170238.", "min": 30},
    "singers": {"pattern": occupation("Q177220"), "min": 110, "kind": "person", "keyword": "singer"},
    "tv-series": {"pattern": "?item wdt:P31 wd:Q5398426.", "min": 75},
    # History
    "us-presidents": {"pattern": held("Q11696"), "min": 0, "kind": "person"},
    "uk-prime-ministers": {"pattern": held("Q14211"), "min": 0, "kind": "person"},
    "indian-prime-ministers": {"pattern": held("Q192711"), "min": 0, "kind": "person"},
    "roman-emperors": {"pattern": held("Q842606"), "min": 30, "kind": "title"},
    "popes": {"pattern": held("Q19546"), "min": 45, "kind": "title"},
    "explorers": {"pattern": occupation("Q11900058"), "min": 50, "kind": "person", "keyword": "explorer|navigator"},
    "empires": {"pattern": "?item wdt:P31/wdt:P279* wd:Q48349.", "min": 30},
    "wars": {"pattern": "?item wdt:P31/wdt:P279* wd:Q198.", "min": 60},
    "battles": {"pattern": "?item wdt:P31 wd:Q178561.", "min": 60},
    "ancient-civilizations": {"pattern": "?item wdt:P31/wdt:P279* wd:Q28171280.", "min": 35},
    # Sport
    "sports": {"pattern": "?item wdt:P31 ?t. VALUES ?t { wd:Q349 wd:Q31629 }", "min": 45},
    "olympic-sports": {"pattern": "?item wdt:P31 wd:Q212434.", "min": 25},
    "premier-league": {"pattern": "?item wdt:P118 wd:Q9448; wdt:P31 wd:Q476028.", "min": 0},
    "la-liga": {"pattern": "?item wdt:P118 wd:Q324867; wdt:P31 wd:Q476028.", "min": 0},
    "serie-a": {"pattern": "?item wdt:P118 wd:Q15804; wdt:P31 wd:Q476028.", "min": 0},
    "bundesliga": {"pattern": "?item wdt:P118 wd:Q82595; wdt:P31 wd:Q476028.", "min": 0},
    "nba": {"pattern": league("National Basketball Association") + " ?item wdt:P31 wd:Q13393265.", "min": 0},
    "nfl": {"pattern": league("National Football League") + " ?item wdt:P31 wd:Q17156793.", "min": 0},
    "ipl": {"pattern": league("Indian Premier League") + " " + TEAM, "min": 0},
    "footballers": {"pattern": occupation("Q937857"), "min": 60, "kind": "person", "keyword": "footballer|soccer|football"},
    "tennis-players": {"pattern": occupation("Q10833314"), "min": 40, "kind": "person", "keyword": "tennis"},
    "cricketers": {"pattern": occupation("Q12299841"), "min": 25, "kind": "person", "keyword": "cricketer"},
    "f1-drivers": {"pattern": occupation("Q10841764"), "min": 40, "kind": "person", "keyword": "racing driver|formula"},
    "basketball-players": {"pattern": occupation("Q3665646"), "min": 40, "kind": "person", "keyword": "basketball"},
    "chess-players": {"pattern": occupation("Q10873124"), "min": 30, "kind": "person", "keyword": "chess"},
    "boxers": {"pattern": occupation("Q11338576"), "min": 40, "kind": "person", "keyword": "boxer"},
    "athletes-sprint": {"pattern": occupation("Q4009406"), "min": 50, "kind": "person", "keyword": "sprinter"},
    # Technology and brands
    "car-makers": {"pattern": "?item wdt:P31 wd:Q786820.", "min": 30},
    "car-models": {"pattern": "?item wdt:P31 wd:Q3231690.", "min": 20},
    "airlines": {"pattern": "?item wdt:P31 wd:Q46970.", "min": 40},
    "programming-languages": {"pattern": "?item wdt:P31/wdt:P279* wd:Q9143.", "min": 40},
    "operating-systems": {"pattern": "?item wdt:P31/wdt:P279* wd:Q9135.", "min": 35},
    "social-networks": {"pattern": "?item wdt:P31/wdt:P279* wd:Q3220391.", "min": 30},
    "tech-companies": {"pattern": "?item wdt:P452 ?ind. VALUES ?ind { wd:Q11661 wd:Q880371 wd:Q4182287 }", "min": 60},
    "websites": {"pattern": "?item wdt:P31/wdt:P279* wd:Q35127.", "min": 90},
    "aircraft": {"pattern": "?item wdt:P31 wd:Q15056993.", "min": 40},
}

# Prompts: (id, text, category, source, group key or None). A group key slices a source by its ?grp binding.
PROMPTS = [
    ("countries", "Name a country", "Geography", "countries", None),
    ("countries-africa", "Name a country in Africa", "Geography", "countries", "africa"),
    ("countries-europe", "Name a country in Europe", "Geography", "countries", "europe"),
    ("countries-asia", "Name a country in Asia", "Geography", "countries", "asia"),
    ("countries-north-america", "Name a country in North America (including Central America and the Caribbean)", "Geography", "countries", "north-america"),
    ("countries-south-america", "Name a country in South America", "Geography", "countries", "south-america"),
    ("countries-oceania", "Name a country in Oceania", "Geography", "countries", "oceania"),
    ("capitals", "Name a national capital city", "Geography", "capitals", None),
    ("capitals-europe", "Name the capital city of a European country", "Geography", "capitals", "europe"),
    ("capitals-asia", "Name the capital city of an Asian country", "Geography", "capitals", "asia"),
    ("capitals-africa", "Name the capital city of an African country", "Geography", "capitals", "africa"),
    ("capitals-americas", "Name the capital city of a country in the Americas", "Geography", "capitals", "americas"),
    ("us-states", "Name a US state", "Geography", "us-states", None),
    ("us-capitals", "Name a US state capital", "Geography", "us-capitals", None),
    ("indian-states", "Name a state of India", "Geography", "indian-states", None),
    ("indian-capitals", "Name the capital city of an Indian state", "Geography", "indian-capitals", None),
    ("canadian-provinces", "Name a Canadian province or territory", "Geography", "canadian-provinces", None),
    ("australian-states", "Name an Australian state", "Geography", "australian-states", None),
    ("million-cities", "Name a city with over a million people", "Geography", "million-cities", None),
    ("million-cities-asia", "Name an Asian city with over a million people", "Geography", "million-cities", "asia"),
    ("million-cities-europe", "Name a European city with over a million people", "Geography", "million-cities", "europe"),
    ("million-cities-africa", "Name an African city with over a million people", "Geography", "million-cities", "africa"),
    ("million-cities-americas", "Name a city in the Americas with over a million people", "Geography", "million-cities", "americas"),
    ("rivers", "Name a river over 1,500 km long", "Geography", "rivers", None),
    ("eight-thousanders", "Name a mountain over 8,000 metres tall", "Geography", "eight-thousanders", None),
    ("seven-thousanders", "Name a mountain over 7,000 metres tall", "Geography", "seven-thousanders", None),
    ("national-parks", "Name a national park", "Geography", "national-parks", None),
    ("skyscrapers", "Name a skyscraper over 300 metres tall", "Geography", "skyscrapers", None),
    ("asteroids", "Name an asteroid", "Space", "asteroids", None),
    ("diseases", "Name a disease", "Science", "diseases", None),
    ("beers", "Name a beer brand or style", "Food & Drink", "beers", None),
    ("museums", "Name a famous museum", "Culture", "museums", None),
    ("singers", "Name a famous singer", "Screen & Music", "singers", None),
    ("tv-series", "Name a TV series", "Screen & Music", "tv-series", None),
    ("battles", "Name a famous battle", "History", "battles", None),
    ("boxers", "Name a famous boxer", "Sport", "boxers", None),
    ("athletes-sprint", "Name a famous sprinter", "Sport", "athletes-sprint", None),
    ("aircraft", "Name an aircraft model", "Technology", "aircraft", None),
    ("volcanoes", "Name a volcano", "Geography", "volcanoes", None),
    ("islands", "Name an island bigger than 20,000 km²", "Geography", "islands", None),
    ("lakes", "Name one of the world's big lakes", "Geography", "lakes", None),
    ("deserts", "Name a desert", "Geography", "deserts", None),
    ("seas", "Name a sea", "Geography", "seas", None),
    ("languages", "Name a language spoken today", "Geography", "languages", None),
    ("currencies", "Name a currency in use today", "Geography", "currencies", None),
    ("moons", "Name a moon in our Solar System", "Space", "moons", None),
    ("moons-jupiter", "Name a moon of Jupiter", "Space", "moons", "jupiter"),
    ("moons-saturn", "Name a moon of Saturn", "Space", "moons", "saturn"),
    ("moons-uranus", "Name a moon of Uranus", "Space", "moons", "uranus"),
    ("constellations", "Name a constellation", "Space", "constellations", None),
    ("space-probes", "Name a space probe", "Space", "space-probes", None),
    ("space-telescopes", "Name a space telescope", "Space", "space-telescopes", None),
    ("astronauts", "Name an astronaut or cosmonaut", "Space", "astronauts", None),
    ("comets", "Name a comet", "Space", "comets", None),
    ("space-agencies", "Name a space agency", "Space", "space-agencies", None),
    ("rockets", "Name a rocket or launch vehicle", "Space", "rockets", None),
    ("astronomers", "Name a famous astronomer", "Space", "astronomers", None),
    ("elements", "Name a chemical element", "Science", "elements", None),
    ("minerals", "Name a mineral", "Science", "minerals", None),
    ("gemstones", "Name a gemstone", "Science", "gemstones", None),
    ("physicists", "Name a famous physicist", "Science", "physicists", None),
    ("chemists", "Name a famous chemist", "Science", "chemists", None),
    ("mathematicians", "Name a famous mathematician", "Science", "mathematicians", None),
    ("inventors", "Name a famous inventor", "Science", "inventors", None),
    ("biologists", "Name a famous biologist", "Science", "biologists", None),
    ("nobel-physics", "Name a winner of the Nobel Prize in Physics", "Science", "nobel-physics", None),
    ("nobel-chemistry", "Name a winner of the Nobel Prize in Chemistry", "Science", "nobel-chemistry", None),
    ("nobel-literature", "Name a winner of the Nobel Prize in Literature", "Culture", "nobel-literature", None),
    ("nobel-peace", "Name a winner of the Nobel Peace Prize", "History", "nobel-peace", None),
    ("dog-breeds", "Name a dog breed", "Nature", "dog-breeds", None),
    ("cat-breeds", "Name a cat breed", "Nature", "cat-breeds", None),
    ("horse-breeds", "Name a horse breed", "Nature", "horse-breeds", None),
    ("mammals", "Name a mammal", "Nature", "mammals", None),
    ("birds", "Name a bird", "Nature", "birds", None),
    ("cheeses", "Name a cheese", "Food & Drink", "cheeses", None),
    ("pasta", "Name a type of pasta", "Food & Drink", "pasta", None),
    ("breads", "Name a type of bread", "Food & Drink", "breads", None),
    ("cocktails", "Name a cocktail", "Food & Drink", "cocktails", None),
    ("fruits", "Name a fruit", "Food & Drink", "fruits", None),
    ("vegetables", "Name a vegetable", "Food & Drink", "vegetables", None),
    ("spices", "Name a spice", "Food & Drink", "spices", None),
    ("herbs", "Name a herb", "Food & Drink", "herbs", None),
    ("desserts", "Name a dessert", "Food & Drink", "desserts", None),
    ("cakes", "Name a type of cake", "Food & Drink", "cakes", None),
    ("indian-dishes", "Name an Indian dish", "Food & Drink", "indian-dishes", None),
    ("italian-dishes", "Name an Italian dish", "Food & Drink", "italian-dishes", None),
    ("japanese-dishes", "Name a Japanese dish", "Food & Drink", "japanese-dishes", None),
    ("mexican-dishes", "Name a Mexican dish", "Food & Drink", "mexican-dishes", None),
    ("chinese-dishes", "Name a Chinese dish", "Food & Drink", "chinese-dishes", None),
    ("french-dishes", "Name a French dish", "Food & Drink", "french-dishes", None),
    ("fast-food", "Name a fast food chain", "Food & Drink", "fast-food", None),
    ("teas", "Name a type of tea", "Food & Drink", "teas", None),
    ("coffee-drinks", "Name a coffee drink", "Food & Drink", "coffee-drinks", None),
    ("greek-gods", "Name a Greek god or goddess", "Culture", "greek-gods", None),
    ("roman-gods", "Name a Roman god or goddess", "Culture", "roman-gods", None),
    ("norse-gods", "Name a Norse god or goddess", "Culture", "norse-gods", None),
    ("hindu-gods", "Name a Hindu deity", "Culture", "hindu-gods", None),
    ("painters", "Name a famous painter", "Culture", "painters", None),
    ("composers", "Name a famous composer", "Culture", "composers", None),
    ("novelists", "Name a famous novelist", "Culture", "novelists", None),
    ("poets", "Name a famous poet", "Culture", "poets", None),
    ("philosophers", "Name a famous philosopher", "Culture", "philosophers", None),
    ("music-genres", "Name a music genre", "Screen & Music", "music-genres", None),
    ("dances", "Name a dance", "Culture", "dances", None),
    ("board-games", "Name a board game", "Culture", "board-games", None),
    ("card-games", "Name a card game", "Culture", "card-games", None),
    ("martial-arts", "Name a martial art", "Sport", "martial-arts", None),
    ("religions", "Name a religion", "Culture", "religions", None),
    ("best-picture", "Name a film that won the Oscar for Best Picture", "Screen & Music", "best-picture", None),
    ("pixar", "Name a Pixar film", "Screen & Music", "pixar", None),
    ("disney-animation", "Name a Walt Disney Animation Studios film", "Screen & Music", "disney-animation", None),
    ("ghibli", "Name a Studio Ghibli film", "Screen & Music", "ghibli", None),
    ("film-directors", "Name a famous film director", "Screen & Music", "film-directors", None),
    ("film-actors", "Name a famous film actor or actress", "Screen & Music", "film-actors", None),
    ("bollywood-actors", "Name an Indian film actor or actress", "Screen & Music", "bollywood-actors", None),
    ("bands", "Name a rock band", "Screen & Music", "bands", None),
    ("beatles-songs", "Name a song by the Beatles", "Screen & Music", "beatles-songs", None),
    ("marvel", "Name a Marvel Comics character", "Screen & Music", "marvel", None),
    ("dc", "Name a DC Comics character", "Screen & Music", "dc", None),
    ("video-games", "Name a video game", "Technology", "video-games", None),
    ("consoles", "Name a video game console", "Technology", "consoles", None),
    ("sitcoms", "Name a TV sitcom", "Screen & Music", "sitcoms", None),
    ("us-presidents", "Name a President of the United States", "History", "us-presidents", None),
    ("uk-prime-ministers", "Name a British Prime Minister", "History", "uk-prime-ministers", None),
    ("indian-prime-ministers", "Name a Prime Minister of India", "History", "indian-prime-ministers", None),
    ("roman-emperors", "Name a Roman emperor", "History", "roman-emperors", None),
    ("popes", "Name a pope", "History", "popes", None),
    ("explorers", "Name a famous explorer", "History", "explorers", None),
    ("empires", "Name an empire from history", "History", "empires", None),
    ("wars", "Name a war", "History", "wars", None),
    ("ancient-civilizations", "Name an ancient civilisation", "History", "ancient-civilizations", None),
    ("sports", "Name a sport", "Sport", "sports", None),
    ("olympic-sports", "Name an Olympic sport", "Sport", "olympic-sports", None),
    ("premier-league", "Name a club that has played in England's Premier League", "Sport", "premier-league", None),
    ("la-liga", "Name a club that has played in Spain's La Liga", "Sport", "la-liga", None),
    ("serie-a", "Name a club that has played in Italy's Serie A", "Sport", "serie-a", None),
    ("bundesliga", "Name a club that has played in Germany's Bundesliga", "Sport", "bundesliga", None),
    ("nba", "Name an NBA team", "Sport", "nba", None),
    ("nfl", "Name an NFL team", "Sport", "nfl", None),
    ("ipl", "Name an IPL cricket team", "Sport", "ipl", None),
    ("footballers", "Name a famous footballer (soccer player)", "Sport", "footballers", None),
    ("tennis-players", "Name a famous tennis player", "Sport", "tennis-players", None),
    ("cricketers", "Name a famous cricketer", "Sport", "cricketers", None),
    ("f1-drivers", "Name a Formula One driver", "Sport", "f1-drivers", None),
    ("basketball-players", "Name a famous basketball player", "Sport", "basketball-players", None),
    ("chess-players", "Name a famous chess player", "Sport", "chess-players", None),
    ("car-makers", "Name a car manufacturer", "Technology", "car-makers", None),
    ("car-models", "Name a car model", "Technology", "car-models", None),
    ("airlines", "Name an airline", "Technology", "airlines", None),
    ("programming-languages", "Name a programming language", "Technology", "programming-languages", None),
    ("operating-systems", "Name an operating system", "Technology", "operating-systems", None),
    ("social-networks", "Name a social network or messaging app", "Technology", "social-networks", None),
    ("tech-companies", "Name a technology company", "Technology", "tech-companies", None),
    ("websites", "Name a famous website", "Technology", "websites", None),
]

GROUP_QIDS = {**CONTINENTS, "jupiter": ["Q319"], "saturn": ["Q193"], "uranus": ["Q324"]}

# ---------------------------------------------------------------------------------------------------------------


def sparql(query: str, cache: Path, refresh: bool) -> list[dict]:
    """Runs a query (cached). Server timeouts fail at once; rate limits and dropped connections are retried."""
    key = hashlib.sha1(query.encode()).hexdigest()[:16]
    path = cache / f"wd-{key}.json"
    if path.exists() and not refresh:
        return json.loads(path.read_text(encoding="utf-8"))
    data = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
    for attempt in range(4):
        try:
            request = urllib.request.Request(ENDPOINT, data=data, headers={
                "User-Agent": USER_AGENT, "Accept": "application/sparql-results+json",
                "Content-Type": "application/x-www-form-urlencoded"})
            with urllib.request.urlopen(request, timeout=70) as response:
                rows = json.load(response)["results"]["bindings"]
            path.write_text(json.dumps(rows), encoding="utf-8")
            return rows
        except urllib.error.HTTPError as error:
            if error.code not in (429, 502, 503, 504):
                raise RuntimeError(f"HTTP {error.code} (query too slow or invalid)") from error
            time.sleep(10 * (attempt + 1))
        except (urllib.error.URLError, ConnectionError) as error:
            if isinstance(getattr(error, "reason", None), TimeoutError):
                raise RuntimeError("client timeout") from error
            time.sleep(5 * (attempt + 1))
        except TimeoutError as error:
            raise RuntimeError("client timeout") from error
    raise RuntimeError("query failed repeatedly")


def fetch_source(name: str, spec: dict, cache: Path, refresh: bool) -> list[dict]:
    """Items as {qid, label, links, groups} with English labels, ordered by fame."""
    common = 'OPTIONAL { ?item wdt:P1843 ?cn. FILTER(LANG(?cn) = "en") }' if spec.get("taxon") else ""
    query = f"""SELECT ?item ?label ?links (SAMPLE(?d) AS ?desc) (SAMPLE(?cn) AS ?common)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?grp), "entity/"); separator="|") AS ?groups) WHERE {{
  {{ {spec['pattern']} }}
  ?item rdfs:label ?label. FILTER(LANG(?label) = "en")
  ?item wikibase:sitelinks ?links. FILTER(?links >= {spec.get('min', 0)})
  OPTIONAL {{ ?item schema:description ?d. FILTER(LANG(?d) = "en") }}
  {common}
}} GROUP BY ?item ?label ?links ORDER BY DESC(?links) LIMIT {MAX_ANSWERS * 3}"""
    rows = sparql(query, cache, refresh)
    items, seen = [], set()
    for row in rows:
        qid = row["item"]["value"].rsplit("/", 1)[-1]
        if qid in seen:
            continue
        seen.add(qid)
        groups = [g for g in row.get("groups", {}).get("value", "").split("|") if g]
        label, alias = row["label"]["value"], None
        common = row.get("common", {}).get("value")
        if common and normalize(common) != normalize(label):
            label, alias = common[:1].upper() + common[1:], label
        fame = int(row["links"]["value"])
        keyword = spec.get("keyword")
        if keyword and not re.search(keyword, row.get("desc", {}).get("value", ""), re.I):
            fame *= 0.2  # still a correct answer, but players rarely think of them for this prompt
        items.append({"qid": qid, "label": label, "links": fame, "groups": groups, "extra": [alias] if alias else []})
    items.sort(key=lambda item: -item["links"])
    return items


def fetch_aliases(qids: list[str], cache: Path, refresh: bool) -> dict[str, list[str]]:
    aliases: dict[str, list[str]] = {}
    for start in range(0, len(qids), 300):
        chunk = qids[start:start + 300]
        values = " ".join(f"wd:{q}" for q in chunk)
        query = f'SELECT ?item ?alt WHERE {{ VALUES ?item {{ {values} }} ?item skos:altLabel ?alt. FILTER(LANG(?alt) = "en") }}'
        for row in sparql(query, cache, refresh):
            aliases.setdefault(row["item"]["value"].rsplit("/", 1)[-1], []).append(row["alt"]["value"])
    return aliases


def normalize(text: str) -> str:
    """Must match AnswerMatcher.Normalize in the engine."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = text.replace("&", " and ")
    text = re.sub(r"[^a-z0-9 ]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"^the ", "", text)


LABEL_REJECT = re.compile(r"^(list of|category:|template:|project:|wikipedia:|wikidata:|portal:|help:|module:)|^q\d+$", re.I)


def clean_label(label: str) -> str | None:
    label = re.sub(r"\s*\([^)]*\)\s*$", "", label).strip()
    if not label or LABEL_REJECT.search(label) or len(label) > 60 or not normalize(label):
        return None
    return label


def build_answers(items: list[dict], aliases: dict[str, list[str]], kind: str) -> list[list]:
    answers = []
    used_labels = set()
    for item in items:
        label = clean_label(item["label"])
        if not label or normalize(label) in used_labels:
            continue
        used_labels.add(normalize(label))
        names = list(item.get("extra", []))
        for alias in aliases.get(item["qid"], []):
            alias = re.sub(r"\s*\([^)]*\)\s*$", "", alias).strip()
            key = normalize(alias)
            short_code = len(key) <= 3 and not alias.isupper()
            if not key or short_code or len(key) > 40 or len(key.split()) > 6 or key == normalize(label) or key.isdigit():
                continue
            names.append(alias)
        if kind == "person":
            words = normalize(label).split()
            if len(words) >= 2 and len(words[-1]) >= 4 and words[-1].isalpha():
                names.append(label.split()[-1])
        answers.append({"label": label, "links": item["links"], "aliases": names})
        if len(answers) >= MAX_ANSWERS:
            break

    return drop_ambiguous([[a["label"], a["links"], a["aliases"]] for a in answers])


def drop_ambiguous(answers: list[list]) -> list[list]:
    """An alias that points at more than one answer (or at another answer's name) is dropped everywhere."""
    answers = [{"label": label, "links": links, "aliases": aliases} for label, links, aliases in answers]
    owners: dict[str, set[int]] = {}
    for i, answer in enumerate(answers):
        for name in [answer["label"], *answer["aliases"]]:
            owners.setdefault(normalize(name), set()).add(i)
    result = []
    for i, answer in enumerate(answers):
        keep, seen = [], {normalize(answer["label"])}
        for alias in answer["aliases"]:
            key = normalize(alias)
            if key in seen or len(owners[key]) > 1:
                continue
            seen.add(key)
            keep.append(alias)
        keep.sort(key=len)
        result.append([answer["label"], answer["links"], keep[:MAX_ALIASES]])
    return result


def with_priors(answers: list[list]) -> list[list]:
    """Zipf prior over fame rank; answers arrive ordered by fame (or curated popularity)."""
    weights = [1 / (rank + 1) ** ZIPF for rank in range(len(answers))]
    total = sum(weights)
    return [[label, round(weight / total, 6), aliases] for (label, _, aliases), weight in zip(answers, weights)]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="ignore cached query results")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "rare-orbit-cache")
    parser.add_argument("--only", help="fetch a single source (for debugging)")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)

    fetched: dict[str, list[dict]] = {}
    failed = []
    names = [args.only] if args.only else list(SOURCES)

    def run(name: str):
        started = time.time()
        try:
            return name, fetch_source(name, SOURCES[name], args.cache, args.refresh), None, time.time() - started
        except Exception as error:  # noqa: BLE001 - report and carry on with the other sources
            return name, None, error, time.time() - started

    # Wikidata allows up to five concurrent queries per client; stay well under it.
    with ThreadPoolExecutor(max_workers=3) as pool:
        for done, (name, items, error, seconds) in enumerate(pool.map(run, names), 1):
            if error:
                failed.append(name)
                print(f"[{done}/{len(names)}] {name}: FAILED after {seconds:.0f}s ({error})", flush=True)
            else:
                fetched[name] = items
                print(f"[{done}/{len(names)}] {name}: {len(items)} items in {seconds:.0f}s", flush=True)

    qids = sorted({item["qid"] for items in fetched.values() for item in items})
    print(f"Fetching aliases for {len(qids)} items ...")
    aliases = fetch_aliases(qids, args.cache, args.refresh)

    prompts, skipped = [], []
    for pid, text, category, source, group in PROMPTS:
        if source not in fetched:
            skipped.append((pid, "source failed"))
            continue
        items = fetched[source]
        if group:
            wanted = set(GROUP_QIDS[group])
            items = [item for item in items if wanted & set(item["groups"])]
        answers = build_answers(items, aliases, SOURCES[source].get("kind", "thing"))
        if len(answers) < MIN_ANSWERS:
            skipped.append((pid, f"only {len(answers)} answers"))
            continue
        prompts.append({"id": pid, "text": text, "category": category, "answers": with_priors(answers)})

    for prompt in CURATED + MORE:
        ranked = drop_ambiguous([[answer[0], 0, list(answer[1:])] for answer in prompt["answers"]])
        prompts.append({"id": prompt["id"], "text": prompt["text"], "category": prompt["category"], "answers": with_priors(ranked)})

    if args.only:
        for prompt in prompts:
            if prompt["id"].startswith(args.only) or any(p[3] == args.only and p[0] == prompt["id"] for p in PROMPTS):
                print(prompt["id"], [a[0] for a in prompt["answers"][:25]])
        return 0

    document = {
        "version": 1,
        "built": dt.date.today().isoformat(),
        "source": "Wikidata (CC0) and hand-curated sets; priors are a Zipf curve over Wikipedia language coverage",
        "prompts": prompts,
    }
    OUTPUT.write_text(json.dumps(document, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = sum(len(p["answers"]) for p in prompts)
    print(f"\nWrote {OUTPUT.relative_to(ROOT)}: {len(prompts)} prompts, {total} answers, "
          f"{OUTPUT.stat().st_size / 1_048_576:.2f} MB")
    for pid, reason in skipped:
        print(f"  skipped {pid}: {reason}")
    if failed:
        print("Failed sources: " + ", ".join(failed))
    return 0


if __name__ == "__main__":
    sys.exit(main())
