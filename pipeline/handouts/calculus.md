# Limits
> Limits are not on the AIME, but SMT, BMT and older HMMT calculus rounds use them often.

## Key facts
- If $f$ is continuous at $a$, $\lim_{x \to a} f(x) = f(a)$.
- $\lim_{x \to 0} \dfrac{\sin x}{x} = 1$, $\lim_{x \to 0} \dfrac{1 - \cos x}{x^2} = \dfrac12$, $\lim_{n \to \infty}\left(1 + \dfrac1n\right)^n = e$.
- L'Hôpital's rule: for $0/0$ or $\infty/\infty$ forms, $\lim \dfrac fg = \lim \dfrac{f'}{g'}$ when the right side exists.
- Squeeze theorem: if $g \le f \le h$ and $g, h \to L$, then $f \to L$.

## Techniques
1. **Factor and cancel** the term causing $0/0$.
2. **Rationalize** expressions with square roots.
3. **Divide by the highest power** for limits at infinity.
4. **Recognize a Riemann sum**: $\tfrac1n\sum f(k/n) \to \int_0^1 f(x)\,dx$.

## Common traps
- Applying L'Hôpital to a form that is not indeterminate.
- Losing a sign when rationalizing.
- Assuming a limit exists because both one-sided limits look finite.

## Example: Factor and cancel
Find $\displaystyle\lim_{x \to 2} \frac{x^3 - 8}{x - 2}$.

### Solution
$x^3 - 8 = (x - 2)(x^2 + 2x + 4)$, so the limit is $4 + 4 + 4 = 12$.

## Example: A standard trig limit
Find $\displaystyle\lim_{x \to 0} \frac{1 - \cos x}{x^2}$.

### Solution
$1 - \cos x = 2\sin^2(x/2)$, so the expression is $\dfrac12\left(\dfrac{\sin(x/2)}{x/2}\right)^2 \to \dfrac12$.

# Derivatives
> Rates of change, tangent lines and optimization. Used in calculus rounds of SMT, BMT and HMMT.

## Key facts
- Power, product, quotient and chain rules: $(f(g(x)))' = f'(g(x))g'(x)$.
- The tangent line to $y = f(x)$ at $x = a$ is $y = f(a) + f'(a)(x - a)$.
- Local extrema of a differentiable function occur where $f'(x) = 0$; check endpoints too.
- Implicit differentiation handles curves given by equations in $x$ and $y$.

## Techniques
1. **Set up one variable** for optimization problems, then differentiate.
2. **Use implicit differentiation** for related rates and curves.
3. **Check the second derivative** or the sign of $f'$ to classify critical points.

## Common traps
- Forgetting the chain rule factor.
- Reporting the critical point instead of the optimal value.
- Ignoring endpoints of a closed interval.

## Example: A tangent line
Find the tangent line to $y = x^3$ at $x = 2$.

### Solution
$y' = 3x^2 = 12$ at $x = 2$, and $y(2) = 8$. The tangent is $y = 8 + 12(x - 2) = 12x - 16$.

## Example: Largest rectangle under a parabola
A rectangle has its base on the $x$-axis and its top corners on $y = 12 - x^2$. Find its largest area.

### Solution
With corners at $(\pm x, 12 - x^2)$, the area is $A = 2x(12 - x^2)$. $A' = 24 - 6x^2 = 0$ gives $x = 2$, so the maximum area is $4 \cdot 8 = 32$.

# Integrals
> Antiderivatives, areas and substitutions for calculus rounds.

## Key facts
- Fundamental theorem: $\int_a^b f'(x)\,dx = f(b) - f(a)$.
- $u$-substitution reverses the chain rule; integration by parts: $\int u\,dv = uv - \int v\,du$.
- Odd functions integrate to $0$ over $[-a, a]$; even functions give twice the integral over $[0, a]$.
- The area between curves is $\int (\text{top} - \text{bottom})\,dx$.

## Techniques
1. **Spot the inner derivative** for substitution.
2. **Use symmetry** before computing.
3. **King's rule**: $\int_0^a f(x)\,dx = \int_0^a f(a - x)\,dx$, then add the two forms.

## Common traps
- Forgetting to change the limits after a substitution.
- Signed area versus geometric area.
- Dropping a constant factor from the substitution.

## Example: Substitution
Evaluate $\displaystyle\int_0^1 x e^{x^2}\,dx$.

### Solution
With $u = x^2$, $du = 2x\,dx$: $\tfrac12\int_0^1 e^u\,du = \dfrac{e - 1}{2}$.

## Example: Area between curves
Find the area between $y = x^2$ and $y = 2x$.

### Solution
They meet at $x = 0$ and $x = 2$, where $2x \ge x^2$. The area is $\int_0^2 (2x - x^2)\,dx = 4 - \tfrac83 = \tfrac43$.

# Infinite Series
> Sums of infinitely many terms: geometric, telescoping and power series.

## Key facts
- $\sum_{n \ge 0} r^n = \dfrac{1}{1 - r}$ for $|r| < 1$; differentiating gives $\sum_{n \ge 1} nr^{n-1} = \dfrac{1}{(1 - r)^2}$.
- $e^x = \sum \dfrac{x^n}{n!}$, $\ln(1 + x) = x - \dfrac{x^2}{2} + \dfrac{x^3}{3} - \cdots$ for $|x| < 1$ (and at $x = 1$).
- A telescoping series converges to its first surviving terms minus the limit of the tail.
- $\sum 1/n^p$ converges exactly when $p > 1$.

## Techniques
1. **Match a known series** after factoring out constants or substituting $x$.
2. **Telescope with partial fractions.**
3. **Multiply by $r$ and subtract** to sum arithmetico-geometric series.

## Common traps
- Using a power series outside its interval of convergence.
- Starting the index at the wrong value.
- Rearranging conditionally convergent series.

## Example: An arithmetico-geometric sum
Find $\displaystyle\sum_{n=1}^{\infty} \frac{n}{2^n}$.

### Solution
$\sum_{n \ge 1} nx^n = \dfrac{x}{(1 - x)^2}$. At $x = \tfrac12$ this is $\dfrac{1/2}{1/4} = 2$.

## Example: Telescoping
Find $\displaystyle\sum_{n=1}^{\infty} \frac{1}{n(n+1)}$.

### Solution
$\dfrac{1}{n(n+1)} = \dfrac1n - \dfrac{1}{n+1}$; the partial sums are $1 - \dfrac{1}{N+1} \to 1$.
