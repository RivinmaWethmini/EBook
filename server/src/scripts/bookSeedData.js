const BOOK_SEED_DATA = [
  // Academic (6)
  {
    slug: 'effective-java',
    title: 'Effective Java',
    author: 'Joshua Bloch',
    category: 'Academic',
    description:
      'Definitive guide to Java best practices covering generics, lambdas, streams, concurrency, serialization, and robust API design for everyday software engineering.',
    formats: [
      { format: 'Paperback', availableCopies: 5 },
      { format: 'Hardcover', availableCopies: 2 },
      { format: 'E-Book', availableCopies: 10 },
    ],
    palette: { bg: [26, 39, 56], spine: [15, 24, 36], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'designing-data-intensive-applications',
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    category: 'Academic',
    description:
      'In-depth look at storage engines, indexing, replication, partitioning, ACID transactions, and distributed consistency behind reliable modern data systems.',
    formats: [
      { format: 'Hardcover', availableCopies: 4 },
      { format: 'Paperback', availableCopies: 0 },
      { format: 'E-Book', availableCopies: 8 },
    ],
    palette: { bg: [148, 42, 34], spine: [98, 24, 20], accent: [243, 238, 227], trim: [232, 188, 128] },
  },
  {
    slug: 'clean-code',
    title: 'Clean Code',
    author: 'Robert C. Martin',
    category: 'Academic',
    description:
      'A handbook of agile software craftsmanship examining naming, functions, error handling, unit testing, refactoring heuristics, and maintainable code structure.',
    formats: [
      { format: 'Paperback', availableCopies: 6 },
      { format: 'E-Book', availableCopies: 12 },
    ],
    palette: { bg: [34, 52, 46], spine: [20, 32, 28], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'computer-networking-top-down',
    title: 'Computer Networking: A Top-Down Approach',
    author: 'James F. Kurose & Keith W. Ross',
    category: 'Academic',
    description:
      'Explores internet architecture from application protocols (HTTP, DNS) down through TCP/IP transport, routing algorithms, link layers, and network security.',
    formats: [
      { format: 'Hardcover', availableCopies: 3 },
      { format: 'Paperback', availableCopies: 4 },
    ],
    palette: { bg: [38, 46, 66], spine: [22, 28, 42], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'introduction-to-algorithms',
    title: 'Introduction to Algorithms',
    author: 'Thomas H. Cormen',
    category: 'Academic',
    description:
      'Comprehensive reference on data structures, sorting, dynamic programming, greedy strategies, graph algorithms, and rigorous complexity analysis.',
    formats: [
      { format: 'Hardcover', availableCopies: 2 },
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 9 },
    ],
    palette: { bg: [46, 38, 34], spine: [26, 21, 19], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'operating-system-concepts',
    title: 'Operating System Concepts',
    author: 'Abraham Silberschatz',
    category: 'Academic',
    description:
      'Foundational textbook covering process scheduling, threads, synchronization, deadlocks, virtual memory, file systems, and kernel security.',
    formats: [
      { format: 'Paperback', availableCopies: 5 },
      { format: 'Hardcover', availableCopies: 0 },
    ],
    palette: { bg: [32, 48, 56], spine: [18, 28, 34], accent: [217, 84, 30], trim: [243, 238, 227] },
  },

  // Fiction (6)
  {
    slug: 'the-great-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    category: 'Fiction',
    description:
      'Set in the summer of 1922 on Long Island, Nick Carraway chronicles the lavish parties, obsession, and illusion surrounding millionaire Jay Gatsby.',
    formats: [
      { format: 'Hardcover', availableCopies: 4 },
      { format: 'Paperback', availableCopies: 6 },
      { format: 'E-Book', availableCopies: 10 },
    ],
    palette: { bg: [24, 42, 62], spine: [14, 26, 40], accent: [226, 178, 86], trim: [243, 238, 227] },
  },
  {
    slug: '1984',
    title: '1984',
    author: 'George Orwell',
    category: 'Fiction',
    description:
      'In a surveillance state ruled by Big Brother, Ministry of Truth clerk Winston Smith begins a quiet rebellion through memory, language, and forbidden love.',
    formats: [
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 7 },
    ],
    palette: { bg: [132, 36, 28], spine: [84, 22, 18], accent: [243, 238, 227], trim: [17, 17, 17] },
  },
  {
    slug: 'pride-and-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    category: 'Fiction',
    description:
      'Elizabeth Bennet navigates family expectations, social manners, and mistaken first impressions in Regency England.',
    formats: [
      { format: 'Hardcover', availableCopies: 3 },
      { format: 'Paperback', availableCopies: 5 },
    ],
    palette: { bg: [64, 82, 68], spine: [40, 54, 44], accent: [243, 238, 227], trim: [224, 184, 128] },
  },
  {
    slug: 'dune',
    title: 'Dune',
    author: 'Frank Herbert',
    category: 'Fiction',
    description:
      'On the desert planet Arrakis, young Paul Atreides is drawn into political intrigue, ecological survival, and the fate of the galaxy’s most valuable spice.',
    formats: [
      { format: 'Paperback', availableCopies: 0 },
      { format: 'Hardcover', availableCopies: 0 },
      { format: 'E-Book', availableCopies: 6 },
    ],
    palette: { bg: [176, 86, 32], spine: [118, 54, 18], accent: [243, 238, 227], trim: [24, 20, 18] },
  },
  {
    slug: 'the-hobbit',
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    category: 'Fiction',
    description:
      'Bilbo Baggins leaves the comfort of Bag End to join thirteen dwarves and the wizard Gandalf on a perilous journey toward the Lonely Mountain.',
    formats: [
      { format: 'Hardcover', availableCopies: 2 },
      { format: 'Paperback', availableCopies: 4 },
      { format: 'E-Book', availableCopies: 8 },
    ],
    palette: { bg: [44, 72, 48], spine: [26, 46, 30], accent: [224, 172, 76], trim: [243, 238, 227] },
  },
  {
    slug: 'frankenstein',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    category: 'Fiction',
    description:
      'Victor Frankenstein’s pursuit of scientific glory leads to the creation of a sentient being rejected by society, sparking a haunting moral reckoning.',
    formats: [
      { format: 'Hardcover', availableCopies: 0 },
      { format: 'Paperback', availableCopies: 0 },
    ],
    palette: { bg: [42, 46, 52], spine: [24, 27, 32], accent: [217, 84, 30], trim: [243, 238, 227] },
  },

  // Non-Fiction (6)
  {
    slug: 'sapiens',
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    category: 'Non-Fiction',
    description:
      'Traces how Homo sapiens evolved from nomadic foragers to builders of empires, currencies, scientific revolutions, and global networks.',
    formats: [
      { format: 'Hardcover', availableCopies: 4 },
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 9 },
    ],
    palette: { bg: [198, 92, 36], spine: [134, 58, 20], accent: [17, 17, 17], trim: [243, 238, 227] },
  },
  {
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    author: 'James Clear',
    category: 'Non-Fiction',
    description:
      'Practical framework showing how tiny daily improvements, environment design, and cue-routine loops compound into lasting behavioral change.',
    formats: [
      { format: 'Paperback', availableCopies: 8 },
      { format: 'E-Book', availableCopies: 10 },
    ],
    palette: { bg: [32, 32, 34], spine: [17, 17, 17], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'the-design-of-everyday-things',
    title: 'The Design of Everyday Things',
    author: 'Don Norman',
    category: 'Non-Fiction',
    description:
      'Classic exploration of human-centered design, affordances, signifiers, feedback, and why everyday products and interfaces succeed or frustrate users.',
    formats: [
      { format: 'Hardcover', availableCopies: 3 },
      { format: 'Paperback', availableCopies: 6 },
    ],
    palette: { bg: [152, 54, 34], spine: [102, 34, 20], accent: [243, 238, 227], trim: [17, 17, 17] },
  },
  {
    slug: 'thinking-fast-and-slow',
    title: 'Thinking, Fast and Slow',
    author: 'Daniel Kahneman',
    category: 'Non-Fiction',
    description:
      'Nobel laureate Daniel Kahneman examines the interplay between fast intuitive judgment and deliberate analytical reasoning in everyday choices.',
    formats: [
      { format: 'Hardcover', availableCopies: 2 },
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 11 },
    ],
    palette: { bg: [54, 48, 42], spine: [32, 28, 24], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'a-brief-history-of-time',
    title: 'A Brief History of Time',
    author: 'Stephen Hawking',
    category: 'Non-Fiction',
    description:
      'Accessible introduction to cosmology covering the Big Bang, black holes, spacetime curvature, light cones, and the arrow of time.',
    formats: [
      { format: 'Hardcover', availableCopies: 3 },
      { format: 'Paperback', availableCopies: 4 },
    ],
    palette: { bg: [22, 30, 48], spine: [12, 18, 30], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'educated',
    title: 'Educated',
    author: 'Tara Westover',
    category: 'Non-Fiction',
    description:
      'Memoir of a woman raised off the grid in rural Idaho who teaches herself enough to enter university and reflect on family loyalty and self-invention.',
    formats: [
      { format: 'Paperback', availableCopies: 6 },
      { format: 'E-Book', availableCopies: 7 },
    ],
    palette: { bg: [76, 64, 44], spine: [48, 40, 26], accent: [243, 238, 227], trim: [217, 84, 30] },
  },

  // Comics (6)
  {
    slug: 'watchmen',
    title: 'Watchmen',
    author: 'Alan Moore & Dave Gibbons',
    category: 'Comics',
    description:
      'In an alternate 1985 on the brink of Cold War crisis, the murder of a former costumed vigilante draws retired heroes into a stark moral conspiracy.',
    formats: [
      { format: 'Paperback', availableCopies: 7 },
      { format: 'Hardcover', availableCopies: 3 },
      { format: 'E-Book', availableCopies: 12 },
    ],
    palette: { bg: [214, 166, 36], spine: [158, 118, 22], accent: [17, 17, 17], trim: [217, 84, 30] },
  },
  {
    slug: 'maus',
    title: 'Maus',
    author: 'Art Spiegelman',
    category: 'Comics',
    description:
      'Pulitzer Prize-winning graphic memoir recounting Vladek Spiegelman’s survival during the Holocaust alongside his son’s effort to understand their shared past.',
    formats: [
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 9 },
    ],
    palette: { bg: [34, 32, 30], spine: [17, 17, 17], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'persepolis',
    title: 'Persepolis',
    author: 'Marjane Satrapi',
    category: 'Comics',
    description:
      'Autobiographical black-and-white graphic novel depicting Marjane’s childhood in Tehran during the Islamic Revolution and her coming of age abroad.',
    formats: [
      { format: 'Hardcover', availableCopies: 4 },
      { format: 'Paperback', availableCopies: 6 },
    ],
    palette: { bg: [118, 40, 36], spine: [76, 24, 22], accent: [243, 238, 227], trim: [17, 17, 17] },
  },
  {
    slug: 'batman-year-one',
    title: 'Batman: Year One',
    author: 'Frank Miller & David Mazzucchelli',
    category: 'Comics',
    description:
      'Grounded noir origin chronicling Bruce Wayne’s first year defending Gotham City alongside newly arrived detective James Gordon.',
    formats: [
      { format: 'Paperback', availableCopies: 4 },
      { format: 'E-Book', availableCopies: 8 },
    ],
    palette: { bg: [28, 32, 40], spine: [15, 18, 24], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
  {
    slug: 'the-sandman-vol-1',
    title: 'The Sandman: Preludes & Nocturnes',
    author: 'Neil Gaiman',
    category: 'Comics',
    description:
      'After seventy years of captivity, Morpheus—the Lord of Dreams—sets out to recover his stolen artifacts and restore his fractured realm.',
    formats: [
      { format: 'Hardcover', availableCopies: 2 },
      { format: 'Paperback', availableCopies: 5 },
      { format: 'E-Book', availableCopies: 10 },
    ],
    palette: { bg: [40, 48, 66], spine: [24, 28, 42], accent: [224, 180, 108], trim: [243, 238, 227] },
  },
  {
    slug: 'spider-man-blue',
    title: 'Spider-Man: Blue',
    author: 'Jeph Loeb & Tim Sale',
    category: 'Comics',
    description:
      'Reflective limited-series graphic novel in which Peter Parker records Valentine’s Day memories of his early college years in New York.',
    formats: [
      { format: 'Paperback', availableCopies: 6 },
      { format: 'Hardcover', availableCopies: 1 },
    ],
    palette: { bg: [34, 62, 92], spine: [20, 38, 58], accent: [217, 84, 30], trim: [243, 238, 227] },
  },
];

module.exports = BOOK_SEED_DATA;
