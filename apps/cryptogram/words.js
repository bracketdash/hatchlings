/* The contractions the solver knows (from words/), common word pairs, and the sayings used for example puzzles. */
(function (root) {
  "use strict";

  // The contractions are shared with the other word apps: words/words.js.
  const CONTRACTIONS = (root.HLWords || require("../../words/words.js")).CONTRACTIONS;

  // Very common pairs of words, to choose between answers that read equally well word by word.
  const PAIRS = `
of the|in the|to the|on the|for the|to be|it is|it was|is a|is the|was a|was the|there is|there was|there are
i am|i have|i was|i will|i think|you are|you can|you have|we are|we have|they are|he was|she was|he is|she is
give me|tell me|let me|help me|show me|for me|to me|with me|of a|in a|as a|with a|to do|to go|to see|to make|to have
will be|would be|can be|must be|should be|could be|may be|might be|has been|have been|had been|is not|was not|do not
and the|and i|but i|that is|that the|this is|what is|who is|all the|one of|out of|is to|is only|only to|not to
from the|by the|at the|with the|into the|over the|than the|is in|in my|of my|of his|of her|in his|in her
if you|if i|if we|if it|if he|if she|if they|if the|has a|had a|have a|is no|no one|like a|like the|a little|a lot|a few
as the|as it|as well|so much|so that|such a|i can|i do|you do|you will|do you|are you|can you|will you|it will|we can
we will|they will|he had|she had|at all|at least|at last|in fact|of course|and a|but the|but not|not the|not a|is it
was it|of all|of their|of our|of your|of this|of that|in this|in that|in your|in our|to it|to you|to his|to her
to their|on a|for a|for you|for it|by a|at a|from a|with his|with her|with you|about the|about it|what you|what i
when you|when i|when the|where the|how to|how much|how many|more than|less than|rather than|each other|the same
the first|the best|the most|the world|the way|the end|the one|a man|a good|a great|a new|all of|some of|most of
part of|kind of|because of|in order|is that|was that|that you|that i|that it|that he|that we|you can't|i don't
it's a|it's not|is all|is what|it has|he has|she has|no man|no more|never be|always be|not be|to know|to love|to live
`.split(/[|\n]/).map((p) => p.trim()).filter(Boolean);

  // Proverbs and short public-domain quotations. "by" is blank for proverbs.
  const QUOTES = [
    { text: "A stitch in time saves nine.", by: "" },
    { text: "Where there is a will, there is a way.", by: "" },
    { text: "Actions speak louder than words.", by: "" },
    { text: "The early bird catches the worm.", by: "" },
    { text: "Don't count your chickens before they hatch.", by: "" },
    { text: "Necessity is the mother of invention.", by: "" },
    { text: "Fortune favors the bold.", by: "" },
    { text: "Honesty is the best policy.", by: "" },
    { text: "Beauty is in the eye of the beholder.", by: "" },
    { text: "When in Rome, do as the Romans do.", by: "" },
    { text: "All that glitters is not gold.", by: "" },
    { text: "Many hands make light work.", by: "" },
    { text: "There is no place like home.", by: "" },
    { text: "Look before you leap.", by: "" },
    { text: "Practice makes perfect.", by: "" },
    { text: "The quick brown fox jumps over the lazy dog.", by: "" },
    { text: "The best things in life are free.", by: "" },
    { text: "You can't judge a book by its cover.", by: "" },
    { text: "Every cloud has a silver lining.", by: "" },
    { text: "Birds of a feather flock together.", by: "" },
    { text: "A journey of a thousand miles begins with a single step.", by: "Lao Tzu" },
    { text: "Well done is better than well said.", by: "Benjamin Franklin" },
    { text: "Lost time is never found again.", by: "Benjamin Franklin" },
    { text: "Early to bed and early to rise makes a man healthy, wealthy, and wise.", by: "Benjamin Franklin" },
    { text: "The report of my death was an exaggeration.", by: "Mark Twain" },
    { text: "If you tell the truth you don't have to remember anything.", by: "Mark Twain" },
    { text: "All the world's a stage, and all the men and women merely players.", by: "William Shakespeare" },
    { text: "Brevity is the soul of wit.", by: "William Shakespeare" },
    { text: "The better part of valor is discretion.", by: "William Shakespeare" },
    { text: "To be, or not to be, that is the question.", by: "William Shakespeare" },
    { text: "Uneasy lies the head that wears a crown.", by: "William Shakespeare" },
    { text: "Nothing in life is to be feared, it is only to be understood.", by: "Marie Curie" },
    { text: "I think, therefore I am.", by: "Rene Descartes" },
    { text: "The only thing we have to fear is fear itself.", by: "Franklin D. Roosevelt" },
    { text: "A house divided against itself cannot stand.", by: "Abraham Lincoln" },
    { text: "Slow and steady wins the race.", by: "Aesop" },
    { text: "Hope is the thing with feathers that perches in the soul.", by: "Emily Dickinson" },
    { text: "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.", by: "Jane Austen" },
    { text: "It was the best of times, it was the worst of times.", by: "Charles Dickens" },
    { text: "The pen is mightier than the sword.", by: "Edward Bulwer-Lytton" },
    { text: "A friend to all is a friend to none.", by: "Aristotle" },
    { text: "The unexamined life is not worth living.", by: "Socrates" },
    { text: "Fools rush in where angels fear to tread.", by: "Alexander Pope" },
    { text: "To err is human, to forgive divine.", by: "Alexander Pope" },
    { text: "A thing of beauty is a joy forever.", by: "John Keats" },
    { text: "The world is too much with us.", by: "William Wordsworth" },
    { text: "Genius is one percent inspiration and ninety-nine percent perspiration.", by: "Thomas Edison" },
    { text: "Give me liberty, or give me death!", by: "Patrick Henry" },
    { text: "Four score and seven years ago our fathers brought forth on this continent a new nation.", by: "Abraham Lincoln" },
    { text: "The best way out is always through.", by: "Robert Frost" },
    { text: "Two roads diverged in a wood, and I took the one less traveled by.", by: "Robert Frost" },
  ];

  const api = { CONTRACTIONS, PAIRS, QUOTES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CryptogramWords = api;
})(this);
