# Polynomials & Vieta
> Roots, coefficients and the identities that tie them together. A staple of AIME #1–8 and a frequent tool in harder problems.

## Key facts
- For a monic cubic $x^3 + ax^2 + bx + c$ with roots $r, s, t$: $r+s+t = -a$, $rs+st+tr = b$, $rst = -c$. In general the elementary symmetric sums alternate in sign.
- If the leading coefficient is $k$, divide every coefficient by $k$ before applying Vieta.
- Power sums: $r^2+s^2+t^2 = (r+s+t)^2 - 2(rs+st+tr)$. Newton's sums give higher powers: $p_3 = e_1p_2 - e_2p_1 + 3e_3$.
- For monic $P$ with roots $r_i$: $\prod (k - r_i) = P(k)$. So $\prod(1 + r_i) = (-1)^n P(-1)$.
- Remainder theorem: the remainder of $P(x) \div (x - a)$ is $P(a)$. $P(1)$ is the sum of the coefficients.
- Rational root theorem: a rational root $p/q$ in lowest terms has $p$ dividing the constant term and $q$ dividing the leading coefficient.
- Transforming roots: roots $1/r_i$ come from reversing the coefficients; roots $r_i + k$ come from $P(x - k)$; roots $kr_i$ come from $P(x/k)$.

## Techniques
1. **Never solve for the roots** when the question asks for a symmetric expression. Rewrite it in terms of $e_1, e_2, e_3$.
2. **Evaluate at a clever point.** Products like $(2 - r)(2 - s)(2 - t)$ are just $P(2)$.
3. **Subtract the pattern.** If $P(k) = k$ for $k = 1, \dots, n$, then $P(x) - x$ has roots $1, \dots, n$, so $P(x) - x = c(x-1)\cdots(x-n)$.
4. **Compare coefficients** when two polynomial expressions are equal for all $x$.
5. **Palindromic polynomials:** divide by $x^{n/2}$ and substitute $y = x + 1/x$.

## Common traps
- Forgetting that complex roots count. A cubic always has three roots (with multiplicity), even if only one is real.
- Sign errors in Vieta: $rst = -c$ for a cubic, but $rstu = +d$ for a quartic.
- Using Vieta on a non-monic polynomial without dividing by the leading coefficient.

## Example: Symmetric expressions in the roots
Let $r, s, t$ be the roots of $x^3 - 6x^2 + 5x - 1 = 0$. Find $r^2 + s^2 + t^2$ and $(1+r)(1+s)(1+t)$.

### Solution
By Vieta, $e_1 = 6$, $e_2 = 5$, $e_3 = 1$. Then $r^2+s^2+t^2 = e_1^2 - 2e_2 = 36 - 10 = 26$.

For the product, write $P(x) = (x-r)(x-s)(x-t)$. Then $P(-1) = -(1+r)(1+s)(1+t)$. Since $P(-1) = -1 - 6 - 5 - 1 = -13$, the product is $13$.

## Example: Subtracting a pattern
A cubic $P$ with leading coefficient $2$ satisfies $P(1) = 1$, $P(2) = 2$, $P(3) = 3$. Find $P(4)$.

### Solution
$Q(x) = P(x) - x$ is a cubic with leading coefficient $2$ and roots $1, 2, 3$. So $Q(x) = 2(x-1)(x-2)(x-3)$, and $P(4) = 4 + 2 \cdot 3 \cdot 2 \cdot 1 = 16$.

# Equations & Systems
> Solving equations and systems by substitution, symmetry and factoring. Most AIME algebra starts here.

## Key facts
- Symmetric systems in $x, y$: set $s = x + y$ and $p = xy$. Then $x^2 + y^2 = s^2 - 2p$ and $x^3 + y^3 = s^3 - 3ps$.
- $x$ and $y$ are the roots of $t^2 - st + p = 0$; they are real exactly when $s^2 \ge 4p$.
- Adding or subtracting the equations of a cyclic system often produces a factorable equation.
- Squaring both sides can create extraneous solutions. Check every candidate in the original equation.

## Techniques
1. **Look for the combination the question asks for.** You rarely need $x$ and $y$ individually.
2. **Substitute to reduce degree.** In $x^4 - 5x^2 + 4 = 0$ put $u = x^2$.
3. **Factor by grouping** or with Simon's trick: $xy + ax + by = (x + b)(y + a) - ab$.
4. **Subtract equations** in symmetric systems to get a factor like $(x - y)$, then split into cases.
5. **Track the domain.** Logs, square roots and denominators restrict which solutions survive.

## Common traps
- Dividing by an expression that could be zero (and losing the solution where it is).
- Reporting $x$ when the question asks for $x + y$, $m + n$, or "the sum of all solutions".
- Counting ordered pairs as unordered or the reverse.

## Example: Power sums from two equations
Real numbers $x, y$ satisfy $x + y = 7$ and $x^2 + y^2 = 29$. Find $x^3 + y^3$.

### Solution
From $x^2 + y^2 = (x+y)^2 - 2xy$ we get $xy = (49 - 29)/2 = 10$. Then $x^3 + y^3 = (x+y)^3 - 3xy(x+y) = 343 - 210 = 133$.

## Example: A system in disguise
Find the sum of all possible values of $x^2 + y^2$ for integers $x, y$ with $x + y + xy = 11$ and $x^2y + xy^2 = 30$.

### Solution
With $s = x+y$ and $p = xy$ the system reads $s + p = 11$ and $sp = 30$. So $\{s, p\} = \{5, 6\}$.
If $s = 5, p = 6$ then $\{x, y\} = \{2, 3\}$ and $x^2 + y^2 = 13$. If $s = 6, p = 5$ then $\{x, y\} = \{1, 5\}$ and $x^2+y^2 = 26$. The answer is $13 + 26 = 39$.

# Functions & Functional Equations
> Evaluating and pinning down functions from the rules they satisfy. The AIME version asks for a value, not a proof.

## Key facts
- Plugging in special values ($0$, $1$, $-x$, $1/x$, swapped variables) produces new equations about the same unknowns.
- A relation like $f(x+1) = g(f(x))$ makes $f$ on the integers a sequence: compute terms and look for a cycle.
- If $f(a) = f(b)$ forces $a = b$ ($f$ is injective), you can cancel $f$ from both sides.
- Composition: $(f \circ g)(x) = f(g(x))$. An inverse undoes the function: $f(f^{-1}(x)) = x$.

## Techniques
1. **Pair equations.** If the rule involves $f(x)$ and $f(1/x)$, write it again with $x \to 1/x$ and solve the $2 \times 2$ system.
2. **Find $f(0)$ or $f(1)$ first.** Setting variables to $0$ or equal to each other often gives these directly.
3. **Iterate and look for a period.** Compute $f(1), f(2), f(3), \dots$ until a value repeats.
4. **Guess the form, then verify.** If the rule looks linear or quadratic, assume $f(x) = ax + b$ (or $ax^2 + bx + c$), solve for the constants, then check.

## Common traps
- Assuming a nice form without checking it actually satisfies the equation.
- Forgetting the domain: $x \to 1/x$ fails at $x = 0$.
- Off-by-one errors when reducing a large index modulo the period.

## Example: Pairing $x$ with $1/x$
A function satisfies $f(x) + 2f(1/x) = 3x$ for all $x \ne 0$. Find $f(2)$.

### Solution
Replacing $x$ by $1/x$ gives $f(1/x) + 2f(x) = 3/x$. Treat $A = f(x)$ and $B = f(1/x)$ as unknowns: $A + 2B = 3x$ and $2A + B = 3/x$. Eliminating $B$ gives $3A = 6/x - 3x$, so $f(x) = 2/x - x$. Then $f(2) = 1 - 2 = -1$.

## Example: A hidden period
Let $f(1) = 2$ and $f(n+1) = \dfrac{1 + f(n)}{1 - f(n)}$. Find $f(2026)$.

### Solution
Compute: $f(2) = 3/(-1) = -3$, $f(3) = (-2)/4 = -1/2$, $f(4) = (1/2)/(3/2) = 1/3$, $f(5) = (4/3)/(2/3) = 2$. The values repeat with period $4$. Since $2026 \equiv 2 \pmod 4$, $f(2026) = f(2) = -3$.

# Sequences & Series
> Arithmetic, geometric and recursive sequences, and the sums built from them. Telescoping is the single most useful trick.

## Key facts
- Arithmetic: $a_n = a_1 + (n-1)d$ and $S_n = n(a_1 + a_n)/2$.
- Geometric: $a_n = a_1 r^{n-1}$, $S_n = a_1(1 - r^n)/(1 - r)$, and for $|r| < 1$ the infinite sum is $a_1/(1 - r)$.
- $\sum k = n(n+1)/2$, $\sum k^2 = n(n+1)(2n+1)/6$, $\sum k^3 = \left(n(n+1)/2\right)^2$.
- Partial fractions: $\dfrac{1}{k(k+d)} = \dfrac{1}{d}\left(\dfrac{1}{k} - \dfrac{1}{k+d}\right)$.
- A linear recurrence $a_{n} = pa_{n-1} + qa_{n-2}$ is solved by the roots of $x^2 = px + q$.

## Techniques
1. **Telescope.** Rewrite each term as a difference $g(k) - g(k+1)$ so the sum collapses.
2. **Write out terms.** Ten terms of a strange recurrence usually reveal a pattern or a period.
3. **Pair terms from the ends** (Gauss's trick) for sums with symmetry.
4. **Differentiate a geometric series** to sum $\sum k x^k$: it equals $x/(1-x)^2$ for $|x| < 1$.

## Common traps
- Miscounting terms: from $a$ to $b$ inclusive there are $b - a + 1$.
- Forgetting the surviving terms at both ends of a telescoping sum.
- Applying the infinite geometric formula when $|r| \ge 1$.

## Example: A telescoping series
Evaluate $\displaystyle\sum_{k=1}^{\infty} \frac{1}{k(k+2)}$.

### Solution
$\dfrac{1}{k(k+2)} = \dfrac12\left(\dfrac1k - \dfrac{1}{k+2}\right)$. In the sum, every $1/k$ with $k \ge 3$ cancels, leaving $\dfrac12\left(1 + \dfrac12\right) = \dfrac34$.

## Example: A periodic recurrence
Let $a_1 = 1$, $a_2 = 3$ and $a_n = a_{n-1} - a_{n-2}$ for $n \ge 3$. Find $a_1 + a_2 + \cdots + a_{100}$.

### Solution
The sequence runs $1, 3, 2, -1, -3, -2, 1, 3, \dots$ with period $6$, and each period sums to $0$. Since $100 = 6 \cdot 16 + 4$, the sum equals the first four terms: $1 + 3 + 2 - 1 = 5$.

# Inequalities & Optimization
> Finding maxima and minima. On the AIME this means a clean inequality with an equality case you can name.

## Key facts
- AM-GM: for nonnegative reals, $\dfrac{a_1 + \cdots + a_n}{n} \ge \sqrt[n]{a_1 \cdots a_n}$, with equality when all are equal.
- QM $\ge$ AM $\ge$ GM $\ge$ HM.
- Cauchy-Schwarz: $(a_1^2 + \cdots)(b_1^2 + \cdots) \ge (a_1b_1 + \cdots)^2$. Engel form: $\sum \dfrac{x_i^2}{y_i} \ge \dfrac{(\sum x_i)^2}{\sum y_i}$.
- A quadratic $ax^2 + bx + c$ with $a > 0$ has its minimum at $x = -b/(2a)$.
- $x^2 \ge 0$ (the trivial inequality) is behind completing the square.

## Techniques
1. **Split terms to make the product constant.** To maximize $x^2y$ with $x + y$ fixed, apply AM-GM to $\tfrac x2, \tfrac x2, y$.
2. **Complete the square** for quadratics in one or two variables.
3. **Guess the equality case** from symmetry, then prove the bound with an inequality that is tight there.
4. **For integers, test neighbours.** Find the real optimum, then check the nearest integer candidates.
5. **Check the boundary** of the domain as well as interior critical points.

## Common traps
- Using AM-GM with an equality case that violates the constraints.
- Bounding by a value that is never actually attained.
- Forgetting that AM-GM needs nonnegative terms.

## Example: Splitting for AM-GM
Positive reals $x, y$ satisfy $x + y = 10$. Find the maximum of $x^2y$.

### Solution
$x^2y = 4 \cdot \dfrac x2 \cdot \dfrac x2 \cdot y \le 4\left(\dfrac{x/2 + x/2 + y}{3}\right)^3 = 4\left(\dfrac{10}{3}\right)^3 = \dfrac{4000}{27}$.
Equality needs $x/2 = y$, so $x = 20/3$ and $y = 10/3$, which is allowed. The maximum is $4000/27$.

## Example: Cauchy-Schwarz
Find the minimum of $(a + b)\left(\dfrac1a + \dfrac4b\right)$ over positive reals $a, b$.

### Solution
By Cauchy-Schwarz, $(a + b)\left(\dfrac1a + \dfrac4b\right) \ge \left(\sqrt a \cdot \dfrac{1}{\sqrt a} + \sqrt b \cdot \dfrac{2}{\sqrt b}\right)^2 = 9$. Equality holds when $b = 2a$, so the minimum is $9$.

# Logarithms & Exponents
> Converting between exponential and logarithmic form. Usually an early AIME problem, sometimes hidden inside a harder one.

## Key facts
- $\log_a x = y \iff a^y = x$, defined for $a > 0$, $a \ne 1$, $x > 0$.
- $\log(xy) = \log x + \log y$, $\log(x^k) = k\log x$, $\log_{a^k} b^m = \tfrac mk \log_a b$.
- Change of base: $\log_a b = \dfrac{\ln b}{\ln a}$, so $\log_a b \cdot \log_b c = \log_a c$ and $\log_a b = 1/\log_b a$.
- $a^{\log_a x} = x$. The number of digits of $N$ is $\lfloor \log_{10} N \rfloor + 1$.

## Techniques
1. **Move everything to one base.** Usually the smallest base that appears.
2. **Substitute $u = \log x$** to turn a log equation into a polynomial equation.
3. **Chain changes of base.** Products like $\log_2 3 \cdot \log_3 5 \cdot \log_5 8$ collapse.
4. **Take logs of both sides** when the unknown is in an exponent.

## Common traps
- Solutions that make an argument of a log nonpositive must be discarded.
- $\log(a + b) \ne \log a + \log b$.
- Confusing $\log_a b$ with $\log_b a$ when changing base.

## Example: One base
Solve $\log_2 x + \log_4 x + \log_{16} x = 7$.

### Solution
$\log_4 x = \tfrac12\log_2 x$ and $\log_{16} x = \tfrac14\log_2 x$. So $\tfrac74\log_2 x = 7$, giving $\log_2 x = 4$ and $x = 16$.

## Example: A chain of exponents
If $2^a = 3$, $3^b = 5$ and $5^c = 8$, find $abc$.

### Solution
$a = \log_2 3$, $b = \log_3 5$, $c = \log_5 8$. The product telescopes by change of base: $abc = \log_2 8 = 3$.

# Complex Numbers
> Algebra and geometry in the complex plane: polar form, roots of unity and rotations.

## Key facts
- $|z|^2 = z\bar z$, $|zw| = |z||w|$, and $\overline{z + w} = \bar z + \bar w$.
- Polar form: $z = re^{i\theta} = r(\cos\theta + i\sin\theta)$. De Moivre: $z^n = r^ne^{in\theta}$.
- The $n$th roots of unity $\omega^k = e^{2\pi i k/n}$ satisfy $x^n - 1 = \prod_{k=0}^{n-1}(x - \omega^k)$, and they sum to $0$ for $n \ge 2$.
- $1 + x + \cdots + x^{n-1} = \prod_{k=1}^{n-1}(x - \omega^k)$.
- Multiplying by $e^{i\theta}$ rotates a point by $\theta$ about the origin.

## Techniques
1. **Switch to polar form** for powers and products.
2. **Use roots-of-unity factorizations** to evaluate products like $\prod (2 - \omega^k)$.
3. **Conjugate to extract real parts:** $\operatorname{Re} z = (z + \bar z)/2$.
4. **Model geometry with complex numbers.** Rotations, regular polygons and equilateral triangles become one-line computations.

## Common traps
- Arguments are only defined up to multiples of $2\pi$.
- $\sqrt{z}$ has two values. Be careful with "the" square root of a complex number.
- Forgetting that the roots of a real polynomial come in conjugate pairs, but those of a complex polynomial need not.

## Example: A large power
Compute $(1 + i)^{20}$.

### Solution
$1 + i = \sqrt2\,e^{i\pi/4}$, so $(1+i)^{20} = 2^{10}e^{5\pi i} = -1024$.

## Example: A product over roots of unity
Let $\omega = e^{2\pi i/5}$. Find $(1 - \omega)(1 - \omega^2)(1 - \omega^3)(1 - \omega^4)$.

### Solution
$\prod_{k=1}^{4}(x - \omega^k) = 1 + x + x^2 + x^3 + x^4$. Setting $x = 1$ gives $5$.

# Trigonometry
> Identities, special angles and sums of trig values. AIME trig problems reward symmetry and telescoping.

## Key facts
- $\sin^2 x + \cos^2 x = 1$, $\sin 2x = 2\sin x\cos x$, $\cos 2x = 2\cos^2 x - 1 = 1 - 2\sin^2 x$.
- $\sin(90^\circ - x) = \cos x$ and $\tan(90^\circ - x) = 1/\tan x$.
- Sum to product: $\sin a + \sin b = 2\sin\tfrac{a+b}{2}\cos\tfrac{a-b}{2}$.
- $\tan(a + b) = \dfrac{\tan a + \tan b}{1 - \tan a \tan b}$.
- Exact values at $15^\circ$, $18^\circ$, $30^\circ$, $36^\circ$, $45^\circ$, $60^\circ$ and $72^\circ$ are worth knowing.

## Techniques
1. **Pair complementary angles.** $\sin^2 k^\circ + \sin^2(90-k)^\circ = 1$.
2. **Multiply by a helpful factor.** For products of cosines of doubling angles, multiply by $\sin$ of the smallest angle and apply the double-angle formula repeatedly.
3. **Telescope** with identities like $\cot x - \cot 2x = \dfrac{1}{\sin 2x}$.
4. **Convert to complex exponentials** when sums of $\cos k\theta$ appear.

## Common traps
- Mixing degrees and radians.
- Losing solutions of $\sin x = c$ (there are two per period).
- Squaring a trig equation without checking for extraneous roots.

## Example: Complementary pairs
Find $\sin^2 1^\circ + \sin^2 2^\circ + \cdots + \sin^2 89^\circ$.

### Solution
Pair $k$ with $90 - k$: each pair contributes $\sin^2 k^\circ + \cos^2 k^\circ = 1$. There are $44$ pairs ($k = 1, \dots, 44$) plus the middle term $\sin^2 45^\circ = \tfrac12$. The sum is $44.5$.

## Example: A product of cosines
Find $\cos 20^\circ \cos 40^\circ \cos 80^\circ$.

### Solution
Multiply by $\sin 20^\circ$ and use $\sin 2x = 2\sin x\cos x$ three times:
$$\sin 20^\circ\cos 20^\circ\cos 40^\circ\cos 80^\circ = \tfrac18 \sin 160^\circ = \tfrac18\sin 20^\circ.$$
Dividing by $\sin 20^\circ$ gives $\tfrac18$.

# Floor, Ceiling & Absolute Value
> Integer parts and distances. Split into cases and count carefully.

## Key facts
- $x = \lfloor x \rfloor + \{x\}$ with $0 \le \{x\} < 1$, and $\lfloor x + n \rfloor = \lfloor x \rfloor + n$ for integers $n$.
- $\lfloor n/k \rfloor$ counts the multiples of $k$ in $1, \dots, n$.
- Hermite: $\lfloor x \rfloor + \lfloor x + \tfrac1n \rfloor + \cdots + \lfloor x + \tfrac{n-1}{n} \rfloor = \lfloor nx \rfloor$.
- $|x - a|$ is the distance from $x$ to $a$. A sum $\sum |x - a_i|$ is minimized at a median of the $a_i$.

## Techniques
1. **Name the integer part.** Set $n = \lfloor x \rfloor$ and $f = \{x\}$, solve for $f$, and keep only $0 \le f < 1$.
2. **Group by value.** In $\sum \lfloor \sqrt k \rfloor$, count how many $k$ give each value.
3. **Reduce modulo the period.** $\lfloor n/2 \rfloor + \lfloor n/3 \rfloor$ depends on $n \bmod 6$ after removing multiples of $6$.
4. **Absolute values: split at the zeros** of each expression inside the bars.

## Common traps
- $\lfloor -2.5 \rfloor = -3$, not $-2$.
- Off-by-one errors at the endpoints of each block of equal values.
- Losing solutions when a case split misses a boundary point.

## Example: Working modulo 6
For how many positive integers $n \le 1000$ is $\lfloor n/2 \rfloor + \lfloor n/3 \rfloor + \lfloor n/6 \rfloor = n$?

### Solution
Write $n = 6q + r$ with $0 \le r \le 5$. The left side is $6q + \lfloor r/2 \rfloor + \lfloor r/3 \rfloor$, so we need $\lfloor r/2 \rfloor + \lfloor r/3 \rfloor = r$. Checking $r = 0, \dots, 5$, only $r = 0$ works. The multiples of $6$ up to $1000$ number $166$.

## Example: Grouping by value
Find $\lfloor \sqrt1 \rfloor + \lfloor \sqrt2 \rfloor + \cdots + \lfloor \sqrt{100} \rfloor$.

### Solution
$\lfloor \sqrt k \rfloor = m$ for the $2m + 1$ values $k = m^2, \dots, (m+1)^2 - 1$. For $m = 1, \dots, 9$ this gives $\sum m(2m+1) = 2 \cdot 285 + 45 = 615$, and $k = 100$ adds $10$. The total is $625$.

# Word Problems & Rates
> Motion, work, mixtures and clocks. Translate carefully, then the algebra is short.

## Key facts
- Distance $=$ rate $\times$ time. Objects moving toward each other close at the sum of their speeds; in the same direction, at the difference.
- Work rates add: if jobs take $a$ and $b$ hours alone, together they take $\dfrac{1}{1/a + 1/b}$ hours.
- Average speed over a trip is total distance divided by total time, not the average of the speeds.
- Clock hands: the minute hand moves $6^\circ$ per minute, the hour hand $0.5^\circ$ per minute.

## Techniques
1. **Name one unknown per quantity** and write one equation per sentence of the problem.
2. **Use the event that ties things together**: "they arrive at the same time", "they meet", "the tank is full".
3. **Work in rates per hour** (or per minute) and convert units at the end.
4. **Draw a timeline** for problems with staggered starts.

## Common traps
- Averaging speeds instead of using total distance over total time.
- Mixing minutes and hours.
- Answering with the time when the question asks for a distance (or the reverse).

## Example: Pipes and a drain
Two pipes fill a tank in $6$ hours and $3$ hours. A drain empties the full tank in $4$ hours. With all three open, how long does the empty tank take to fill?

### Solution
The net rate is $\tfrac16 + \tfrac13 - \tfrac14 = \tfrac{2 + 4 - 3}{12} = \tfrac14$ tank per hour, so it takes $4$ hours.

## Example: Catching up
A car leaves town at $40$ mph. One hour later a second car follows the same road at $60$ mph. How far from town does it catch the first car?

### Solution
If the second car drives $t$ hours, the first has driven $t + 1$ hours. Setting $40(t+1) = 60t$ gives $t = 2$. They meet $120$ miles from town.
