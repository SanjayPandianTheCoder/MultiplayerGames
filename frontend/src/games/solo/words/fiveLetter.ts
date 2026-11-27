/**
 * Five-letter words for Daily Five. Answers are common, family-friendly words; the extra list holds other
 * common words that are accepted as guesses but never chosen as an answer. Kept as plain text to stay small.
 */

const ANSWER_TEXT = `
about above actor adult after again agent agree ahead alarm album alert alike alive allow alone
along alpha amber amuse angel anger angle angry ankle apple apply apron arena argue arise armor
arrow aside asset audio avoid awake award aware bacon badge bagel baker basic basin batch beach
beard beast begin being bench berry birth black blade blame bland blank blast blaze blend bless
blind block bloom blown board boast bonus boost booth bound brain brake brand brave bread break
brick bride brief bring brisk broad brook broom brown brush build bunch burst cabin cable camel
candy canoe cargo carry catch cause chain chair chalk charm chart chase cheap check cheek cheer
chess chest chick chief child chill chirp choir chord civic claim clash class clean clear clerk
click cliff climb clock close cloth cloud clown coach coast cocoa color comet coral couch count
court cover crane crash crate crawl cream crisp crowd crown crumb crust curve cycle daily dairy
daisy dance delay depth diary dizzy dough draft drain drama dream dress drift drill drive eager
eagle early earth easel eight elbow elder empty enjoy enter entry equal error essay event every
exact exist extra fable faint fairy faith false fancy feast fence ferry fetch fever field fifty
final flame flash fleet flock flood floor flour fluid flute focus foggy force forge forty frame
fresh front frost fruit funny fuzzy giant glass globe glove grace grade grain grand grape graph
grass great green greet grill group grove guard guess guest guide habit happy harsh heart heavy
hedge hello hippo hobby honey horse hotel house human humor hurry ideal image index inner input
irony issue ivory jelly jewel joint jolly judge juice jumbo kayak kitty knack knock koala label
large laser later laugh layer learn lemon level light lilac limit linen llama lodge logic loose
lucky lunar lunch magic major mango maple march match mayor medal melon merry metal meter midst
minor mirth model money month moose motor mount mouse mouth movie music nerve never night ninja
noble noise north novel nurse ocean offer often olive onion opera orbit order otter outer owner
paint panda panel paper party pasta patch peace peach pearl pedal penny perch phone photo piano
piece pilot pizza place plain plane plant plate plaza plump point polar porch pouch power press
price pride prize proof proud pupil puppy quack queen quest quick quiet quilt quite quota quote
radar radio raise rally range rapid raven reach ready relax reply ridge right river roast robin
robot rocky round route royal ruler rural salad sauce scale scarf scene scent scoop score scout
shade shake shape share shark sharp sheep sheet shelf shell shine shiny shirt shore short shout
sight silly skate skill skirt slate sleep slice slide slope smart smile smoke snack snake solar
solid solve sound south space spare spark speak speed spell spend spice spine spoon sport spray
squad stack staff stage stair stamp stand start state steam steel stick still stone storm story
stove straw strip study style sugar sunny super sweet swift swing table taste teach tease thank
theme thick thing think third thumb tiger toast today topic torch total touch towel tower trace
track trade trail train treat trend trick truck truly trust truth tulip tutor twist uncle under
union unity upper urban usual valid value vapor video visit vital vivid vocal voice wagon watch
water whale wheat wheel while white whole woman world worry wrist write yacht young youth zebra
`

const EXTRA_GUESS_TEXT = `
aback abate abbey abide abode abort abyss acids acorn acres acrid acted acute adage adapt added
adept admin admit adobe adopt adore adorn affix afire afoot agile aging aglow agony aided aimed
aisle alias alibi alien align alley allot alloy aloft aloha aloud altar alter amaze amend amino
amiss among ample amply angst anime annex annoy antic anvil apart aphid aptly arbor ardor areas
armed aroma array ashen ashes asked askew aspen atlas atoll atoms attic audit auger avail avert
avian awful axial axiom azure badly baked balmy banjo banks barge barns baron based bases basil
basis baste baton batty bayou beads beady beams beans bears beefy beets befit began beget beige
bells belly below bends beret berth beset bezel bicep biker bikes bills binge bingo biome birch
birds bison bites bleak bleat blimp blink bliss blitz bloat blond blood blues bluff blunt blurb
blurt blush boats bogus bongo books booms boots bored bossy botch bowls boxer boxes brace braid
brash brass bravo brawn breed brews briar bribe brine brink briny broil broke brood broth brunt
brute bucks buddy budge buggy bugle built bulge bulky bully bumpy bunny burly burnt burro buses
bushy butte buyer bylaw cacao cache caddy cadet cagey cairn cakes calls calms cameo camps canal
canny canon caper capes carat cards cared cares carol carve cases cater caves cedar cello cells
chafe chaff champ chant chaos chaps chard chats cheat chewy chide chili chime chimp china chips
choke chomp chore chose chuck chunk churn cider cinch circa cited civil clamp clang clank clasp
claws cleat cleft cling clips cloak clove clubs cluck clued clump clung coals coats cobra codes
coins colon colts comic comma conch condo cones cooks copse cords corgi corny cough could coupe
covet crabs crack craft cramp crank craze creak credo creed creek creep crepe crept crest cried
crime crimp croak croft crony crook crops cross croup crude cruel crush crypt cubby cubes cubic
cumin cupid curio curls curly curry cutie cyber daddy dally dandy dared dated dates deals dealt
deans death debit debut decaf decal decay decks decor decoy decry deeds deity delis delta delve
demon demur denim dense depot derby desks deter detox deuce devil dials diced digit dimes dimly
dined diner dingo dingy dirge dirty disco disks ditch ditto ditty diver docks dodge dodgy dogma
doing dolly donor donut doors dopey doubt doves dowdy dowel downy dozen drake drank drape drawl
drawn dread dregs dried drier drips droll drone drool droop dross drove drown druid drums dryad
dryer dryly duchy ducks ducts duels duets dukes dully dummy dumps dumpy dunes dusky dusts dusty
duvet dwarf dwell dwelt dying earns eased eaten eater eaves ebbed ebony edged edges edict edify
eerie egret eject elate elect elegy elfin elite elope elude elves email embed ember emcee emits
emote enact endow enemy ennui ensue envoy epoch epoxy equip erase erect erode erred erupt ether
ethic evade evict evoke exalt exams excel exert exile exits expel extol exult facet facts faded
fades fails fairs fakes falls famed fangs farce fared farms fatal fated fault fauna favor fears
feats feeds feign feint felon femur fends feral ferns fewer fiber ficus fiend fiery fifth fight
filed filet filly films filmy filth finch finds fined finer fired fires firms first fishy fists
fives fixed fizzy fjord flags flair flake flaky flank flaps flare flask flats flaws fleas fleck
flees flesh flick flier flies fling flint flips flirt flits float flops flora floss flown flows
fluff fluke flung flunk flush foams foamy focal foils folds folio folks folly fonts foods fools
foray fords forgo forks forms forte forts forum found fowls foxes foyer frail frank fraud frays
freak freed frets fried frill frisk frock frogs frond froze fudge fuels fully fumes funds fungi
funky furry fuses fussy gabby gaffe gaily gains gales gamer games gamma gamut gangs gasps gassy
gates gauge gaunt gauze gavel gawky gazed gazes gears gecko geese genie genre germs ghost ghoul
giddy gifts girls girth given giver gizmo glade gland glare glaze gleam glean glide glint gloat
gloom glory gloss glows glued glyph gnash gnats gnaws gnome goals goats godly going golly goner
gongs goody gooey goofy goose gorge gouge gourd gowns grabs grams grant grasp grate grave gravy
graze greed grids grief grime grimy grind grins gripe grips grits groan groom gross grout growl
grown grubs gruel gruff grunt guava guild guile guilt guise gulch gulls gully gumbo gummy guppy
gusto gusts gusty hairs hairy halls halts halve hands handy hangs hardy hares harms harps hasty
hatch hated hates hauls haunt haven havoc hawks hazel heads heady heaps heard hears heath heats
heels hefty heist helix helps hence herbs herds heron hikes hills hilly hinge hints hired hitch
hives hoard hoist holes holly homer homes honor hoods hooks hoots hoped hopes horns hosts hotly
hound hours hover howdy hulls humid humph humus hunch hunts hurts husky hutch hydro hyena hyper
icier icily icing icons ideas idiom idler idyll igloo imply inane inbox incur inept inert infer
ingot inked inlay inlet intro ionic irate irons isles itchy items jacks jails jaunt jazzy jeans
jerky jests jetty jiffy joins joked joker jokes jolts joust jowls jumps jumpy juror karma kebab
keels keeps khaki kicks kilns kilts kinds kings kinks kiosk kites knead kneel knees knelt knobs
knoll knots known knows kudos laced lacks ladle laity lakes lambs lamps lance lands lanes lanky
lapel lapse larch lasso lasts latch lathe latte lawns leads leafy leaks leaky leans leaps leapt
lease leash least leave ledge leech leery lefty legal lemur lends lever liege lifts liked liken
limbs limes limps lined liner lines lingo links lions lipid lisps lists lived liver loads loans
loath lobby lobes local locks locus lofts lofty logos loner looks loops loopy lorry lotus lousy
loved lover lower lowly loyal lumpy lunge lurch lures lying lyric macaw macho macro madam magma
maids mains maize makes malls mambo manes mange mangy mania manic manor marks marry marsh masks
mason masts mates mauve maxim maybe meals mealy meant meats meaty medic melds melee melts mends
menus meows mercy merge merit mesas messy metro micro midge might miles mills mimes mimic mince
minds miner mines mints minty minus miser mists misty mites mixed mixer moats mocha modal modem
moist molar molds moldy moles moody moons moped mopes moral morph mossy motel moths motif motto
mound mourn mousy moved mover mower mucky muddy muffs mulch mules mummy munch mural murky mused
mushy musty mutts myrrh nacho nails naive named names nanny nasal nasty natal naval navel nears
necks needs needy neigh nerdy nests newer newly nicer niche nicks niece nifty nines ninth nobly
nodes nomad notch noted notes nouns nudge nutty nylon oaken oasis oaths obeys occur odder oddly
oiled olden omits onset opens opted optic orate organ other ought ounce outdo ovals ovate ovens
overt ovoid owing owned oxide ozone paced packs pacts paddy pages pails pains pairs palms pangs
pants papal parka parks parry parse parts pasty paths patio patty pause paved payee peaks pears
pecan peeks peels peeps peers pelts penal pence perks perky pesky pests petal petty phase phony
piggy piled piles pills pinch pines pinky pinto pints pious piped piper pipes pique pitch pithy
pivot pixel pixie plaid plank plans plays plead pleat plods plots plows ploys pluck plugs plumb
plume plums plunk plush poach poems poets poise poked poker pokey poles polka polls ponds pools
poppy pores ports poses posse posts pours pouty prank prawn prays preen preys prime primo print
prior prism privy probe prods prone prong props prose prowl proxy prune psalm pudgy puffs puffy
pulls pulse pumps punch punts purge purrs purse pushy putty quads quail quake qualm quark quart
quash quasi query queue quill quips quirk rabbi rabid raced racer races radii rafts raids rails
rains rainy raked rakes ramen ranch ranks rants rarer raspy rated rates ratio ratty raved rayon
razor reads realm reaps rears rebar rebel rebus rebut recap recur reeds reefs reels refer regal
rehab reign relay relic remit renew rents repay repel rerun reset resin rests retro retry reuse
revel rhino rhyme rider rides rifle rifts rigid rigor rings rinks rinse riots ripen riper risen
riser risks risky rites rival rivet roach roads roams roars robes rocks rodeo rogue roles rolls
roofs rooms roost roots ropes roses rotor rouge rough rouse rowdy rowed rower rugby ruins ruled
rules rumba rumor runny rupee rusts rusty sacks sadly safer sages sails saint sales salon salsa
salts salty salve salvo sands sandy saner sappy sassy sated satin saucy sauna saute saved savor
savvy scald scalp scaly scamp scans scant scare scars scary scoff scold scone scope scorn scour
scowl scrap scrub scuba scuff seals seams sears seats seeds seems seeps seize sells sends sepia
serum serve setup seven sever shack shady shaft shaky shall shame shard shawl shear sheen sheer
shied shift shins shoal shock shoes shone shook shoot shops shots shown shows showy shrew shrub
shrug shuck shuns shunt sides sidle siege sieve sifts sighs sigma signs silks silky sills silos
silty since sinew singe sings sinks siren sites sixth sixty sizes skews skids skier skies skimp
skims skins skips skulk skull skunk slabs slack slain slang slant slaps slash sleds sleek sleet
slept slick slime slimy sling slink slips slits slogs slosh sloth slots slows slugs slump slung
slurp slush slyly smack small smash smear smell smelt smirk smith smock smoky snags snail snaps
snare snarl sneak sneer snide sniff snipe snips snoop snore snort snout snowy snubs snuck snuff
soaks soapy soars sober socks sodas sofas soggy soils solos sonar songs sonic sorry sorts souls
soups soupy spade spans spasm spawn spear speck specs spied spike spiky spill spilt spins spiny
spire spite spits splat split spoil spoke spoof spook spool spore spots spout spree sprig spunk
spurn spurs spurt squat stabs stain stake stale stalk stall stark stars stash stave stays stead
steak steal steep steer stems steps stern stews stiff sting stink stint stirs stoic stoke stole
stomp stony stood stool stoop stops stork stout strap stray strut stubs stuck studs stuff stump
stung stunk stunt suave suits sulks sulky sumac surer surfs surge surly sushi swabs swamp swans
swaps swarm swath swats sways swear sweat sweep swell swept swill swims swine swirl swish swoon
swoop sword swore sworn swung synod syrup tabby taboo tacit tacks tacky taffy tails taint taken
takes tales talks talon tamed tamer tames tango tangy tanks taped taper tapes tapir tardy tarot
tarts tasks tasty tatty taunt tawny teams tears teary teddy teems teeth tells tempo tends tenet
tenor tense tenth tents tepid terms terse tests testy texts thaws theft their there these thief
thigh thorn those three threw throb throw thuds thump thyme tiara tibia ticks tidal tides tight
tilde tiles tilts timed timer times timid tints tires titan title toads token tolls tombs tonal
toned tones tongs tonic tools tooth topaz toque torso totem totes tough tours towed towns toxic
trait tramp trams traps trash trawl trays tread trees trial tribe tried trims tripe trips trite
troll troop trope trots trout trove truce trump trunk truss tubby tuber tubes tucks tufts tumor
tuned tunes tunic turbo turns tusks twang tweak tweed tweet twice twigs twine twins twirl tying
typed types udder ulcer ultra uncut undid undue unfit unify unite units unlit until unzip upset
urged urges usage usher utter vague vales valet valor valve vanes vases vaunt vegan veils veins
venom vents venue verbs verge verse vests vials vicar views vigil vigor villa vines vinyl viola
viper viral virus visor vista vogue voids volts voted votes vouch vowed vowel wacky waded wafer
wager wages wails waist waits waive wakes walks walls waltz wands wanes wants wards warms warns
warps warty wasps waste waved waves wears weary weave wedge weeds weedy weeks weeps weigh weird
welds wells whack wharf whelp where which whiff whims whine whiny whips whirl whisk wicks widen
wider widow width wield wilds wills wimpy wince winch winds windy wings winks wiped wipes wired
wires wiser wispy witch witty woken women woods woody wools woozy words wordy works worse worst
worth would wound woven wraps wrath wreak wreck wrens wrest wring wrong wrote wrung wryly yanks
yards yawns yearn years yeast yells yelps yield yodel yokel yolks yours yummy zeros zesty zippy
zonal zones zooms
`

const toWords = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .map((word) => word.toUpperCase())

/** Words that can be chosen as a puzzle answer, uppercase and sorted. */
export const FIVE_LETTER_ANSWERS: readonly string[] = toWords(ANSWER_TEXT)

/** Every accepted guess (answers included), uppercase. */
export const FIVE_LETTER_GUESSES: ReadonlySet<string> = new Set([
  ...FIVE_LETTER_ANSWERS,
  ...toWords(EXTRA_GUESS_TEXT),
])
