# Divisibility & Divisors
> Factor first. Almost every divisor question is a question about prime exponents.

## Key facts
- If $n = p_1^{e_1}\cdots p_k^{e_k}$, then $n$ has $(e_1 + 1)\cdots(e_k + 1)$ divisors.
- The sum of the divisors is $\prod \dfrac{p_i^{e_i + 1} - 1}{p_i - 1}$, and the product of the divisors is $n^{d(n)/2}$.
- Perfect squares are exactly the numbers with an odd number of divisors.
- If $d \mid a$ and $d \mid b$, then $d \mid ax + by$ for all integers $x, y$.
- Divisibility tests: $3$ and $9$ by digit sum; $11$ by alternating digit sum; $4$ and $8$ by the last two or three digits.

## Techniques
1. **Reduce with division.** To find when $n + a \mid f(n)$, write $f(n) = (n + a)q(n) + r$; then $n + a \mid r$.
2. **Count divisors with constraints** by restricting the exponent choices.
3. **Pair divisors** $d$ and $n/d$ for sums and products.
4. **Use $\gcd$** to separate common factors (see GCD & LCM).

## Common traps
- Forgetting $1$ and $n$ itself, or negative divisors when the problem allows them.
- Miscounting exponents in the factorization.
- Missing small values of $n$ that make a divisor condition trivially true.

## Example: Counting and summing divisors
Find the number and the sum of the positive divisors of $720$.

### Solution
$720 = 2^4 \cdot 3^2 \cdot 5$. Number: $5 \cdot 3 \cdot 2 = 30$. Sum: $(1 + 2 + 4 + 8 + 16)(1 + 3 + 9)(1 + 5) = 31 \cdot 13 \cdot 6 = 2418$.

## Example: Divisibility by division
For how many positive integers $n$ does $n + 3$ divide $n^2 + 15$?

### Solution
$n^2 + 15 = (n + 3)(n - 3) + 24$, so we need $n + 3 \mid 24$. With $n \ge 1$, $n + 3 \in \{4, 6, 8, 12, 24\}$, giving $n = 1, 3, 5, 9, 21$: five values.

# Modular Arithmetic
> Remainders, cycles of powers and the Chinese remainder theorem.

## Key facts
- Congruences can be added, subtracted and multiplied. Division by $a$ modulo $n$ works when $\gcd(a, n) = 1$.
- Fermat: $a^{p-1} \equiv 1 \pmod p$ for prime $p \nmid a$. Euler: $a^{\varphi(n)} \equiv 1 \pmod n$ when $\gcd(a, n) = 1$.
- Chinese remainder theorem: congruences modulo pairwise coprime moduli have a unique solution modulo their product.
- To work modulo $1000$, work modulo $8$ and $125$ separately and combine.

## Techniques
1. **Find the cycle** of $a^k \bmod n$ by computing the first few powers.
2. **Split the modulus** into coprime prime powers, solve each, combine with CRT.
3. **Use negative residues**: $99 \equiv -1 \pmod{100}$ simplifies powers.
4. **Binomial theorem**: $(10 + 1)^n \equiv 1 + 10n \pmod{100}$.

## Common traps
- Reducing an exponent modulo $n$ instead of modulo the cycle length.
- Dividing both sides of a congruence by a number that shares a factor with the modulus.
- Off-by-one errors when the cycle starts after a few terms.

## Example: Last two digits
Find the last two digits of $7^{2026}$.

### Solution
$7^4 = 2401 \equiv 1 \pmod{100}$. Since $2026 = 4 \cdot 506 + 2$, $7^{2026} \equiv 7^2 = 49 \pmod{100}$. The last two digits are $49$.

## Example: Chinese remainder theorem
Find the smallest positive $x$ with $x \equiv 2 \pmod 3$, $x \equiv 3 \pmod 5$, $x \equiv 2 \pmod 7$.

### Solution
The first and third conditions say $x \equiv 2 \pmod{21}$. Among $2, 23, 44, 65, 86$, only $23$ is $3 \bmod 5$. So $x = 23$ (and every solution is $23 \bmod 105$).

# Primes & Factorization
> Prime factorizations, factorials and the identities that factor big numbers.

## Key facts
- Every integer $n > 1$ factors uniquely into primes.
- Legendre: the exponent of $p$ in $n!$ is $\lfloor n/p \rfloor + \lfloor n/p^2 \rfloor + \cdots$. Trailing zeros of $n!$ come from the exponent of $5$.
- $a^2 - b^2 = (a - b)(a + b)$, $a^3 \pm b^3 = (a \pm b)(a^2 \mp ab + b^2)$, and Sophie Germain: $a^4 + 4b^4 = (a^2 + 2ab + 2b^2)(a^2 - 2ab + 2b^2)$.
- To test whether $n$ is prime, check primes up to $\sqrt n$.

## Techniques
1. **Factor with identities** before reaching for trial division.
2. **Count prime exponents** for factorials, binomial coefficients and products.
3. **Show compositeness** by exhibiting a factorization valid for all $n$ beyond small cases.
4. **Work with exponents** of each prime separately when comparing products.

## Common traps
- Treating $1$ as prime.
- Forgetting higher powers $p^2, p^3, \dots$ in Legendre's formula.
- Missing a small exception (often $n = 1$) where a factor equals $1$.

## Example: Trailing zeros
How many zeros does $2026!$ end with?

### Solution
$\lfloor 2026/5 \rfloor + \lfloor 2026/25 \rfloor + \lfloor 2026/125 \rfloor + \lfloor 2026/625 \rfloor = 405 + 81 + 16 + 3 = 505$.

## Example: Sophie Germain
For which positive integers $n$ is $n^4 + 4$ prime?

### Solution
$n^4 + 4 = (n^2 + 2n + 2)(n^2 - 2n + 2)$. The second factor is $(n - 1)^2 + 1$, which equals $1$ only for $n = 1$. So only $n = 1$ works, giving the prime $5$.

# Digits & Bases
> Place value in base 10 and other bases, digit sums and repeating decimals.

## Key facts
- A number with digits $\overline{d_k\cdots d_1d_0}$ in base $b$ equals $\sum d_ib^i$, with $0 \le d_i < b$.
- $n \equiv (\text{digit sum}) \pmod 9$ in base $10$; in base $b$, modulo $b - 1$.
- A repeating decimal $0.\overline{a_1\cdots a_k} = \dfrac{\overline{a_1\cdots a_k}}{10^k - 1}$.
- $N$ has $\lfloor \log_b N \rfloor + 1$ digits in base $b$.

## Techniques
1. **Write out place value** ($100a + 10b + c$) and turn digit conditions into equations.
2. **Remember the digit bound** $d < b$ when solving for an unknown base.
3. **Use digit sums** for divisibility by $9$ (or $b - 1$) and $11$ (or $b + 1$).
4. **Count by position**: fix the leading digit, then count the rest.

## Common traps
- Allowing a leading zero.
- Forgetting that every digit must be less than the base.
- Mixing up the base of the problem with base $10$ in mental arithmetic.

## Example: A repeating decimal
Write $0.\overline{36}$ as a fraction in lowest terms.

### Solution
$0.\overline{36} = \dfrac{36}{99} = \dfrac{4}{11}$.

## Example: An unknown base
In what base $b$ does $123_b$ equal $38$?

### Solution
$b^2 + 2b + 3 = 38$ gives $b^2 + 2b - 35 = 0$, so $b = 5$. The digits $1, 2, 3$ are all less than $5$, so this is valid.

# GCD & LCM
> Common divisors and multiples, and the Euclidean algorithm.

## Key facts
- $\gcd(a, b) \cdot \operatorname{lcm}(a, b) = ab$ for positive integers.
- In prime-exponent form, $\gcd$ takes the minimum exponent of each prime and $\operatorname{lcm}$ the maximum.
- Euclid: $\gcd(a, b) = \gcd(b, a \bmod b)$.
- $\gcd(a^m - 1, a^n - 1) = a^{\gcd(m, n)} - 1$.
- Bezout: $ax + by = c$ has integer solutions exactly when $\gcd(a, b) \mid c$.

## Techniques
1. **Run the Euclidean algorithm on expressions**: $\gcd(n^2 + 1, n + 1) = \gcd(2, n + 1)$.
2. **Count pairs exponent by exponent.** For each prime, count exponent pairs with the right min or max, then multiply.
3. **Write $a = dx$, $b = dy$** with $\gcd(x, y) = 1$ when the gcd is given.

## Common traps
- Counting ordered pairs when unordered pairs are asked for, or the reverse.
- Forgetting that $\gcd(x, y) = 1$ after factoring out $d$.
- Applying $\gcd \cdot \operatorname{lcm} = ab$ to three numbers (it fails).

## Example: Powers of two minus one
Find $\gcd(2^{24} - 1, 2^{18} - 1)$.

### Solution
$\gcd(2^{24} - 1, 2^{18} - 1) = 2^{\gcd(24, 18)} - 1 = 2^6 - 1 = 63$.

## Example: Pairs with a given LCM
How many ordered pairs $(a, b)$ of positive integers have $\operatorname{lcm}(a, b) = 72$?

### Solution
$72 = 2^3 \cdot 3^2$. For the prime $2$, the exponent pair needs maximum $3$: $2 \cdot 3 + 1 = 7$ pairs. For $3$, maximum $2$: $5$ pairs. The answer is $7 \cdot 5 = 35$.

# Diophantine Equations
> Integer solutions: factor, bound, and check residues.

## Key facts
- $ax + by = c$ is solvable in integers exactly when $\gcd(a, b) \mid c$. Solutions step by $b/g$ in $x$ and $a/g$ in $y$.
- Simon's favorite factoring trick: $xy + ax + by = c \iff (x + b)(y + a) = c + ab$.
- Primitive Pythagorean triples are $(m^2 - n^2, 2mn, m^2 + n^2)$ with $m > n$, coprime, opposite parity.
- Squares are $0$ or $1 \bmod 4$ and $0$, $1$ or $4 \bmod 8$ (odd squares are $1 \bmod 8$).

## Techniques
1. **Factor** into a product equal to a constant, then run through divisor pairs.
2. **Bound** the variables using sizes or inequalities, then check the few cases.
3. **Reduce modulo a small number** to rule out cases.
4. **Parametrize** linear equations and count the parameter values that keep variables positive.

## Common traps
- Forgetting negative divisor pairs (or including them when variables must be positive).
- Missing the zero solution or the boundary case.
- Counting $(x, y)$ and $(y, x)$ inconsistently.

## Example: A linear equation
How many solutions in positive integers does $3x + 5y = 100$ have?

### Solution
$x = (100 - 5y)/3$ needs $5y \equiv 100 \equiv 1 \pmod 3$, so $y \equiv 2 \pmod 3$. With $x > 0$ we need $y < 20$: $y = 2, 5, 8, 11, 14, 17$. That is $6$ solutions.

## Example: Simon's trick
Find all positive integer solutions of $xy - 2x - 3y = 0$.

### Solution
Add $6$: $(x - 3)(y - 2) = 6$. Positive solutions need both factors positive (the negative pairs make $x$ or $y$ nonpositive): $(1, 6), (2, 3), (3, 2), (6, 1)$, giving $(x, y) = (4, 8), (5, 5), (6, 4), (9, 3)$.
