# Counting & Casework
> Organized counting: multiply independent choices, add disjoint cases, and subtract what you don't want.

## Key facts
- Multiplication principle: independent choices multiply. Addition principle: disjoint cases add.
- Complementary counting: (wanted) $=$ (total) $-$ (unwanted).
- Stars and bars: the number of ways to write $n$ as an ordered sum of $k$ nonnegative integers is $\binom{n+k-1}{k-1}$; of $k$ positive integers, $\binom{n-1}{k-1}$.
- Inclusion-exclusion: $|A \cup B| = |A| + |B| - |A \cap B|$, and so on for more sets.
- Overcounting: if every object is counted exactly $m$ times, divide by $m$.

## Techniques
1. **Choose the case split carefully.** Split on the most restrictive feature (the first digit, the largest part, the position of a special item).
2. **Count the complement** whenever "at least one" appears.
3. **Find a bijection** to something easier to count, such as stars and bars or lattice paths.
4. **List small cases** to check a formula before trusting it.

## Common traps
- Cases that overlap, so some objects are counted twice.
- Leading zeros in digit problems.
- Treating identical objects as distinct, or distinct objects as identical.

## Example: At least one 7
How many four-digit positive integers contain at least one digit $7$?

### Solution
There are $9000$ four-digit numbers. Those with no $7$ have $8$ choices for the first digit and $9$ for each other digit: $8 \cdot 9^3 = 5832$. The answer is $9000 - 5832 = 3168$.

## Example: Stars and bars with a cap
How many ordered triples of integers $(a, b, c)$ with $1 \le a, b, c \le 5$ satisfy $a + b + c = 10$?

### Solution
Without the cap there are $\binom{9}{2} = 36$ positive solutions. If $a \ge 6$, set $a' = a - 5 \ge 1$: then $a' + b + c = 5$ has $\binom42 = 6$ solutions. The same holds for $b$ and $c$, and two variables cannot both exceed $5$. The answer is $36 - 3 \cdot 6 = 18$.

# Probability
> Counting with a denominator. Define the sample space so every outcome is equally likely.

## Key facts
- With equally likely outcomes, $P(A) = |A|/|\Omega|$.
- $P(\text{not } A) = 1 - P(A)$, and $P(A \cup B) = P(A) + P(B) - P(A \cap B)$.
- Independent events multiply: $P(A \cap B) = P(A)P(B)$.
- Conditional probability: $P(A \mid B) = P(A \cap B)/P(B)$.
- Geometric probability: for points chosen uniformly in a region, probability is a ratio of areas (or lengths, volumes).

## Techniques
1. **Fix an ordered sample space** (ordered draws, labelled dice) so outcomes are equally likely.
2. **Use the complement** for "at least one".
3. **Use symmetry.** By symmetry, any one of $n$ people is equally likely to be first, last, or chosen.
4. **Draw the region** for continuous problems and compute areas.
5. **Condition on the first step** when the process unfolds over time.

## Common traps
- Mixing ordered and unordered counts in the numerator and the denominator.
- Assuming independence that isn't there (drawing without replacement).
- Forgetting to reduce $m/n$ to lowest terms before computing $m + n$.

## Example: Prime sums
Two fair dice are rolled. What is the probability that the sum is prime?

### Solution
The prime sums are $2, 3, 5, 7, 11$, occurring in $1, 2, 4, 6, 2$ of the $36$ ordered outcomes. The probability is $15/36 = 5/12$.

## Example: Geometric probability
Numbers $x$ and $y$ are chosen independently and uniformly from $[0, 1]$. Find the probability that $|x - y| < \tfrac13$.

### Solution
In the unit square, the region $|x - y| \ge \tfrac13$ is two right triangles with legs $\tfrac23$, of total area $\left(\tfrac23\right)^2 = \tfrac49$. The probability is $1 - \tfrac49 = \tfrac59$.

# Expected Value
> Average outcomes. Linearity of expectation turns hard counting problems into easy sums.

## Key facts
- $E[X] = \sum x \cdot P(X = x)$.
- Linearity: $E[X + Y] = E[X] + E[Y]$ always, even for dependent variables.
- Indicator variables: if $X$ counts how many events happen, $E[X] = \sum P(\text{event}_i)$.
- If each trial succeeds with probability $p$, the expected number of trials until the first success is $1/p$.

## Techniques
1. **Write the quantity as a sum of indicators** and add their probabilities.
2. **Split a waiting process into stages**, each with its own success probability, and add the expected lengths.
3. **Set up state equations:** $E_{\text{state}} = 1 + \sum p_i E_{\text{next}_i}$, then solve.
4. **Use symmetry** to argue two expectations are equal.

## Common traps
- Computing the full distribution when linearity would do.
- Multiplying expectations of dependent variables.
- Forgetting the step that moves you between states in a state equation.

## Example: Fixed points
A permutation of $1, 2, \dots, n$ is chosen at random. What is the expected number of fixed points?

### Solution
Let $X_i = 1$ if $i$ stays in place. $P(X_i = 1) = 1/n$, so by linearity $E[X] = n \cdot \tfrac1n = 1$, for every $n$.

## Example: Waiting for two faces
A fair die is rolled until both a $1$ and a $6$ have appeared. What is the expected number of rolls?

### Solution
Stage 1 waits for either face: success probability $\tfrac26$, expected $3$ rolls. Stage 2 waits for the remaining face: probability $\tfrac16$, expected $6$ rolls. The total is $3 + 6 = 9$.

# Recursion & States
> Count or compute by relating a problem to smaller copies of itself.

## Key facts
- Condition on the last (or first) step to write $a_n$ in terms of earlier terms.
- Strings of length $n$ with no two consecutive $1$s satisfy $a_n = a_{n-1} + a_{n-2}$: Fibonacci numbers.
- For random processes, each state gets a probability or expectation, and each equation looks one step ahead.
- Many recurrences are periodic or eventually periodic modulo a small number.

## Techniques
1. **Define the right quantity.** Sometimes you need two sequences (strings ending in $0$ and strings ending in $1$).
2. **Compute small cases by hand** and build a table up to $n$.
3. **For probabilities, set up one equation per state** and solve the linear system.
4. **Exploit symmetry** to merge states that behave the same way.

## Common traps
- Wrong initial conditions (is the empty string allowed?).
- Recurrences that double count because the cases overlap.
- Absorbing states written as unknowns instead of known values ($0$ or $1$).

## Example: No two consecutive 1s
How many binary strings of length $10$ have no two consecutive $1$s?

### Solution
A valid string ends in $0$ (preceded by any valid string of length $n - 1$) or in $01$ (preceded by any valid string of length $n - 2$). So $a_n = a_{n-1} + a_{n-2}$ with $a_1 = 2$, $a_2 = 3$. Continuing: $5, 8, 13, 21, 34, 55, 89, 144$. The answer is $144$.

## Example: Waiting for HH
A fair coin is flipped until two heads in a row appear. What is the expected number of flips?

### Solution
Let $E_0$ be the expected remaining flips from the start (or after a tail) and $E_1$ after a single head. Then $E_0 = 1 + \tfrac12E_1 + \tfrac12E_0$ and $E_1 = 1 + \tfrac12 \cdot 0 + \tfrac12E_0$. Substituting gives $E_0 = 6$.

# Grids, Paths & Tilings
> Lattice paths, board coverings and moves on a grid. Most reduce to binomial coefficients or a recurrence.

## Key facts
- Paths from $(0,0)$ to $(m, n)$ using unit steps right and up: $\binom{m+n}{m}$.
- Paths that never go above the diagonal from $(0,0)$ to $(n,n)$: the Catalan number $\frac{1}{n+1}\binom{2n}{n}$.
- Domino tilings of a $2 \times n$ board follow $t_n = t_{n-1} + t_{n-2}$.
- Checkerboard coloring: every domino covers one black and one white square.

## Techniques
1. **Fill in counts square by square**: the number of paths to a point is the sum of the counts to its neighbours that lead into it.
2. **Subtract paths through forbidden points**, using inclusion-exclusion for several.
3. **Use coloring or parity** to prove a tiling is impossible or to count by color.
4. **Reflect** paths that cross a line to count the ones that do.

## Common traps
- Double-subtracting paths through two forbidden points.
- Counting grid squares instead of grid points (an $n \times n$ board has $(n+1)^2$ points).
- Forgetting rotations or reflections when the problem treats them as the same.

## Example: Avoiding a point
How many up/right lattice paths go from $(0,0)$ to $(5,5)$ without passing through $(2,2)$?

### Solution
All paths: $\binom{10}{5} = 252$. Paths through $(2,2)$: $\binom42 \cdot \binom63 = 6 \cdot 20 = 120$. The answer is $252 - 120 = 132$.

## Example: Domino tilings
In how many ways can a $2 \times 8$ board be tiled with $1 \times 2$ dominoes?

### Solution
The leftmost column is covered by one vertical domino (leaving $2 \times 7$) or by two horizontal ones (leaving $2 \times 6$). So $t_n = t_{n-1} + t_{n-2}$ with $t_1 = 1$, $t_2 = 2$: $3, 5, 8, 13, 21, 34$. The answer is $34$.

# Graphs & Networks
> Vertices and edges: tournaments, friendships, road networks and walks.

## Key facts
- Handshake lemma: the sum of the degrees is twice the number of edges.
- The complete graph $K_n$ has $\binom n2$ edges and $\binom n3$ triangles.
- A tree on $n$ vertices has $n - 1$ edges.
- A connected graph has an Euler circuit exactly when every degree is even.
- In a bipartite graph every closed walk has even length.

## Techniques
1. **Count edges via degrees** (or degrees via edges).
2. **Count walks with a table**: the number of walks ending at each vertex after $k$ steps is the sum over its neighbours after $k - 1$ steps.
3. **Look at the complement graph** when the condition is about non-edges.
4. **Use symmetry** to group vertices that play the same role.

## Common traps
- Counting each edge twice (once from each end).
- Confusing walks (vertices may repeat) with paths (they may not).
- Assuming a graph is connected when the problem doesn't say so.

## Example: Round robin
Eight teams each play every other team once. How many games are played?

### Solution
Each game is an edge of $K_8$: $\binom82 = 28$ games.

## Example: Walks on a square
How many walks of length $4$ on the vertices of a square start and end at the same corner, moving along an edge each step?

### Solution
Track how many walks end at each vertex. Starting at $A$: after one step, $1$ each at the two neighbours; after two, $2$ at $A$ and $2$ at the opposite corner; after three, $4$ at each neighbour; after four, $8$ at $A$. The answer is $8$.

# Games & Strategy
> Two-player games with perfect information. Work backward from the end.

## Key facts
- A position is losing (a P-position) if every move leads to a winning position for the opponent, and winning if some move leads to a losing one.
- In "take $1$ to $k$ stones, last stone wins", the losing positions are the multiples of $k + 1$.
- Nim: the player to move loses exactly when the XOR (nim-sum) of the heap sizes is $0$.
- Symmetric positions often favour the second player, who copies moves.

## Techniques
1. **Label small positions** W or L and look for a pattern.
2. **Find an invariant** that one player can always restore.
3. **Use a pairing or mirror strategy.**
4. **For Nim-like games, compute nim-sums** and move to a position with nim-sum $0$.

## Common traps
- Mixing up normal play (last move wins) and misère play (last move loses).
- Labelling a position as winning without exhibiting the winning move.
- Assuming the pattern from small cases continues without checking why.

## Example: Take 1 to 3 stones
Starting from $2026$ stones, players alternately take $1$, $2$ or $3$. Whoever takes the last stone wins. Who wins, and with what first move?

### Solution
Multiples of $4$ are losing: whatever you take, the opponent restores a multiple of $4$. Since $2026 = 4 \cdot 506 + 2$, the first player takes $2$, leaving $2024$, and wins.

## Example: Nim
Heaps of $3$, $5$ and $7$ stones. A move removes any number of stones from one heap; the last stone wins. Find a winning first move.

### Solution
The nim-sum is $3 \oplus 5 \oplus 7 = 1 \ne 0$, so the first player wins. Reducing the heap of $3$ to $2$ gives $2 \oplus 5 \oplus 7 = 0$, a losing position for the opponent.

# Permutations & Arrangements
> Ordering objects in a line or around a circle, with and without restrictions.

## Key facts
- $n$ distinct objects in a row: $n!$. With repeats of sizes $a, b, \dots$: $\dfrac{n!}{a!\,b!\cdots}$.
- Around a circle (rotations equal): $(n-1)!$; if reflections are also equal, $(n-1)!/2$.
- Derangements (no object in its own place): $D_n = n!\sum_{k=0}^{n}\frac{(-1)^k}{k!}$: $D_1, \dots, D_6 = 0, 1, 2, 9, 44, 265$.
- If $k$ specific objects must appear in a fixed relative order, divide by $k!$.

## Techniques
1. **Glue adjacent objects** into one block, then multiply by the arrangements inside the block.
2. **Place restricted objects in gaps** to keep them apart.
3. **Use inclusion-exclusion** for "no object in a forbidden position".
4. **Fix one object** to remove rotational symmetry on a circle.

## Common traps
- Forgetting to multiply by the internal order of a glued block.
- Treating a circle like a line.
- Dividing by symmetries that don't actually identify arrangements.

## Example: Repeated letters
How many distinct arrangements of the letters of BANANA are there?

### Solution
Six letters with A repeated $3$ times and N twice: $\dfrac{6!}{3!\,2!} = 60$.

## Example: Keeping two people apart
Five people sit around a round table. In how many seatings (up to rotation) are Ana and Ben not adjacent?

### Solution
All seatings: $(5-1)! = 24$. Seatings with Ana and Ben together: glue them into one block, $(4-1)! \cdot 2 = 12$. The answer is $24 - 12 = 12$.

# Binomial Coefficients & Identities
> Choosing subsets, expanding powers, and the identities that make sums of binomials collapse.

## Key facts
- $\binom nk = \binom{n}{n-k}$ and $\binom nk = \binom{n-1}{k-1} + \binom{n-1}{k}$ (Pascal).
- $(x + y)^n = \sum \binom nk x^ky^{n-k}$, so $\sum \binom nk = 2^n$ and $\sum (-1)^k\binom nk = 0$.
- Hockey stick: $\binom rr + \binom{r+1}{r} + \cdots + \binom nr = \binom{n+1}{r+1}$.
- Vandermonde: $\sum_k \binom mk\binom{n}{r-k} = \binom{m+n}{r}$, so $\sum_k \binom nk^2 = \binom{2n}{n}$.
- Roots-of-unity filter: $\sum_{3 \mid k}\binom nk = \tfrac13\left(2^n + (1+\omega)^n + (1+\omega^2)^n\right)$ with $\omega = e^{2\pi i/3}$.

## Techniques
1. **Expand and read off a coefficient.** The coefficient of $x^k$ in $(ax + b)^n$ is $\binom nk a^kb^{n-k}$.
2. **Tell a counting story** for both sides of an identity.
3. **Substitute special values** ($x = 1$, $-1$, roots of unity) into a binomial expansion.
4. **Use Lucas's theorem** for binomial coefficients modulo a prime.

## Common traps
- Forgetting the powers of the coefficients inside the parentheses.
- Off-by-one errors in the hockey stick identity.
- Sign errors from negative terms in the binomial.

## Example: Reading off a coefficient
Find the coefficient of $x^3$ in $(2x - 1)^7$.

### Solution
The term is $\binom73(2x)^3(-1)^4 = 35 \cdot 8\,x^3$, so the coefficient is $280$.

## Example: A roots-of-unity filter
Find $\binom60 + \binom63 + \binom66$ using a filter, and check it directly.

### Solution
With $\omega = e^{2\pi i/3}$, $1 + \omega = e^{i\pi/3}$, so $(1+\omega)^6 = 1$ and likewise $(1 + \omega^2)^6 = 1$. The filter gives $\tfrac13(64 + 1 + 1) = 22$. Directly: $1 + 20 + 1 = 22$.

# Sets, Subsets & Colorings
> Subsets with conditions, inclusion-exclusion, and coloring problems.

## Key facts
- An $n$-element set has $2^n$ subsets and $\binom nk$ subsets of size $k$.
- Inclusion-exclusion: $|A \cup B \cup C| = \sum|A| - \sum|A \cap B| + |A \cap B \cap C|$.
- Proper colorings with $k$ colors: a path of $n$ vertices has $k(k-1)^{n-1}$; a cycle of $n$ vertices has $(k-1)^n + (-1)^n(k-1)$.
- Pigeonhole: $n + 1$ objects in $n$ boxes force two objects in one box.

## Techniques
1. **Decide element by element.** Each element is in or out (or in one of several parts), so choices multiply.
2. **Use inclusion-exclusion** for "divisible by at least one of" and similar conditions.
3. **Color around a cycle** by first coloring it as a path and correcting the first-last adjacency.
4. **Burnside's lemma** counts colorings up to rotation: average the number fixed by each rotation.

## Common traps
- Forgetting the empty set (or including it when the problem says "nonempty").
- Sign errors in inclusion-exclusion with many sets.
- Treating colorings that differ by a rotation as different when the problem identifies them.

## Example: Divisible by 3, 5 or 7
How many integers from $1$ to $1000$ are divisible by at least one of $3$, $5$, $7$?

### Solution
$333 + 200 + 142 - 66 - 47 - 28 + 9 = 543$, using $\lfloor 1000/d \rfloor$ for $d = 3, 5, 7, 15, 21, 35, 105$.

## Example: Coloring a hexagon's vertices
In how many ways can the vertices of a hexagon (fixed in place) be colored with $3$ colors so that adjacent vertices differ?

### Solution
For a cycle of $n$ vertices with $k$ colors the count is $(k-1)^n + (-1)^n(k-1)$. Here $2^6 + 2 = 66$.
