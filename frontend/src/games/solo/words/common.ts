/**
 * Family-friendly everyday words shared by the solo word games. Word Scramble uses the 4–8 letter list;
 * Hangman uses the longer words and short phrases as well. Everything is uppercase.
 */

const SHORT_TEXT = `
bake bark beam bear bell bird boat bold book cake calm card coin cook corn crab drum duck dust farm fish
flag frog game gift goat gold harp hill home kite lake lamp leaf lion milk moon nest note park pear pond
rain ring road rock rose sail salt sand seed ship shoe snow song star swim tent tree wave wind wolf yarn
apple badge beach berry bread brick brush cabin camel candy chair chalk cloud clown coral crane crown
daisy dance dream eagle fairy feast flute frost fruit ghost giant globe grape honey horse jelly jewel
juice koala lemon llama magic mango maple melon mouse music ocean olive otter panda paint pearl piano
pizza plant puppy quilt radio robin robot salad scarf shark sheep shell skate smile snack snake spoon
stamp storm sugar sunny table tiger toast tower train tulip whale wheat zebra
anchor animal autumn bakery banana basket beaver bottle branch bridge bubble bucket butter button camera
canyon carrot castle cheese cherry circle closet cookie cotton crayon dragon finger flower forest garden
ginger guitar hammer helmet island jacket jungle kettle ladder laptop lizard marble meadow mitten monkey
muffin nature needle noodle orange parrot pebble pencil pepper pickle pillow planet pocket potato puzzle
rabbit rocket saddle shovel silver spider spring squash summer sunset tomato turkey turtle velvet violin
waffle walrus window winter wizard yogurt
balloon battery bicycle blanket cabbage capital caravan cartoon chicken compass costume cupcake curtain
diamond dolphin emerald feather freedom gallery giraffe glacier harvest iceberg jasmine journey kitchen
lantern library lobster mermaid morning mustard octopus orchard pancake panther peacock penguin picture
pumpkin pyramid rainbow raccoon sandals scooter seaside sparrow station sunrise teacher thunder tornado
trumpet unicorn vehicle volcano weather whistle
airplane alphabet backpack bluebird calendar campfire carnival chipmunk dinosaur doorbell elephant
envelope firework flamingo football gardener hedgehog kangaroo keyboard lemonade magician marathon
mountain necklace notebook painting postcard reindeer sandwich scissors seashell shamrock sidewalk
snowball squirrel starfish sunshine treasure umbrella vacation windmill
`

const LONG_TEXT = `
adventure avalanche bookshelf breakfast butterfly chocolate clockwork crocodile dragonfly footprint
grasshopper honeycomb lighthouse orchestra peppermint pineapple sandcastle satellite snowflake
strawberry sunflower telescope trampoline waterfall
`

const PHRASE_TEXT = `
APPLE PIE / BEACH BALL / BIRTHDAY CAKE / FIRE TRUCK / HOT CHOCOLATE / ICE CREAM / JIGSAW PUZZLE /
MAGIC TRICK / PAPER PLANE / PEANUT BUTTER / POLAR BEAR / RAIN BOOTS / ROLLER COASTER / SNOW ANGEL /
TEDDY BEAR / TREE HOUSE / HOT AIR BALLOON / SPACE ROCKET
`

const toWords = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .map((word) => word.toUpperCase())

/** Single words of 4–8 letters. */
export const COMMON_WORDS: readonly string[] = toWords(SHORT_TEXT)

/** Single words of 9 letters or more. */
export const LONG_WORDS: readonly string[] = toWords(LONG_TEXT)

/** Short phrases of two or three words, separated by single spaces. */
export const PHRASES: readonly string[] = PHRASE_TEXT.split('/').map((phrase) =>
  phrase.trim().replace(/\s+/g, ' '),
)
