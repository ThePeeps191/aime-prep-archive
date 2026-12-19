# Triangles
> Lengths, areas and special points of triangles. Most AIME geometry runs through a triangle somewhere.

## Key facts
- Area: $\tfrac12 ab\sin C = rs = \dfrac{abc}{4R} = \sqrt{s(s-a)(s-b)(s-c)}$ (Heron), where $s$ is the semiperimeter.
- Angle bisector theorem: the bisector from $A$ splits $BC$ in the ratio $AB : AC$.
- Stewart's theorem: for a cevian $AD$ with $BD = m$, $DC = n$, $BC = a$: $AB^2 \cdot n + AC^2 \cdot m = a(AD^2 + mn)$.
- The centroid splits each median $2 : 1$. For a right triangle, the inradius is $r = \tfrac{a + b - c}{2}$ and the circumcenter is the midpoint of the hypotenuse.
- Common Pythagorean triples: $3$-$4$-$5$, $5$-$12$-$13$, $8$-$15$-$17$, $7$-$24$-$25$, $20$-$21$-$29$; and the $13$-$14$-$15$ triangle has area $84$.

## Techniques
1. **Drop an altitude** to create right triangles.
2. **Compute the area two ways** to find an inradius, altitude or circumradius.
3. **Use Stewart or the median formula** for cevian lengths instead of coordinates.
4. **Mass points** handle ratios along cevians quickly (see Similarity & Ratios).

## Common traps
- Applying the angle bisector theorem to a median, or the reverse.
- Mixing up which segment is $m$ and which is $n$ in Stewart's theorem.
- Assuming a triangle is right or isosceles because the figure looks that way.

## Example: The 13-14-15 triangle
For a triangle with sides $13, 14, 15$, find the area, the inradius and the circumradius.

### Solution
$s = 21$, so the area is $\sqrt{21 \cdot 8 \cdot 7 \cdot 6} = 84$. Then $r = 84/21 = 4$ and $R = \dfrac{13 \cdot 14 \cdot 15}{4 \cdot 84} = \dfrac{65}{8}$.

## Example: Length of an angle bisector
In triangle $ABC$, $AB = 6$, $AC = 9$, $BC = 10$. The bisector of angle $A$ meets $BC$ at $D$. Find $AD$.

### Solution
By the angle bisector theorem, $BD : DC = 6 : 9$, so $BD = 4$ and $DC = 6$. Stewart: $36 \cdot 6 + 81 \cdot 4 = 10(AD^2 + 24)$, so $540 = 10AD^2 + 240$, $AD^2 = 30$, and $AD = \sqrt{30}$.

# Circles
> Chords, tangents, inscribed angles and power of a point.

## Key facts
- An inscribed angle is half its intercepted arc. Angles subtending the same arc are equal.
- A tangent is perpendicular to the radius at the point of tangency. Two tangents from a point have equal length.
- Power of a point: for chords through $P$, $PA \cdot PB = PC \cdot PD$; with a tangent $PT$, $PT^2 = PA \cdot PB$.
- A chord at distance $d$ from the center of a circle of radius $r$ has length $2\sqrt{r^2 - d^2}$.
- Cyclic quadrilateral: opposite angles sum to $180^\circ$; Ptolemy: $AC \cdot BD = AB \cdot CD + AD \cdot BC$.
- Two circles of radii $r_1, r_2$ whose centers are $d$ apart have a common external tangent of length $\sqrt{d^2 - (r_1 - r_2)^2}$.

## Techniques
1. **Draw the radius to every point of tangency** and to the endpoints of chords.
2. **Look for power of a point** whenever two lines through a point meet a circle.
3. **Angle chase with arcs** to find equal angles and similar triangles.
4. **Connect the centers** of tangent circles: the distance is $r_1 + r_2$ (external) or $|r_1 - r_2|$ (internal).

## Common traps
- Using power of a point with segments measured from the wrong point.
- Forgetting the internal-tangency case.
- Assuming a quadrilateral is cyclic without justification.

## Example: Intersecting chords
Chords $AB$ and $CD$ meet at $P$ with $AP = 4$, $PB = 6$, $CP = 3$. Find $PD$.

### Solution
Power of a point: $AP \cdot PB = CP \cdot PD$, so $24 = 3 \cdot PD$ and $PD = 8$.

## Example: A common tangent
Circles of radii $4$ and $9$ are externally tangent. A common external tangent touches them at $X$ and $Y$. Find $XY$.

### Solution
The centers are $13$ apart. Drop a perpendicular from the smaller center to the radius of the larger one to form a right triangle with hypotenuse $13$ and leg $9 - 4 = 5$. The other leg is $XY = \sqrt{169 - 25} = 12$.

# Polygons & Area
> Areas of polygons by formula, decomposition and coordinates.

## Key facts
- Shoelace formula: for vertices $(x_i, y_i)$ in order, area $= \tfrac12\left|\sum (x_iy_{i+1} - x_{i+1}y_i)\right|$.
- Trapezoid: $\tfrac12(b_1 + b_2)h$. Rhombus or kite: $\tfrac12 d_1d_2$.
- A regular $n$-gon has interior angles $\dfrac{(n-2)180^\circ}{n}$. A regular hexagon of side $s$ has area $\tfrac{3\sqrt3}{2}s^2$.
- Pick's theorem for lattice polygons: $A = I + \tfrac B2 - 1$.
- Triangles with the same height have areas in the ratio of their bases.

## Techniques
1. **Split into triangles** or **subtract** from an enclosing rectangle.
2. **Use the shoelace formula** whenever coordinates are available or easy to set up.
3. **Compare areas through shared heights** to turn length ratios into area ratios.
4. **Use symmetry** in regular polygons: split into congruent triangles from the center.

## Common traps
- Listing shoelace vertices out of order (the polygon then crosses itself).
- Forgetting the $\tfrac12$ in the shoelace formula.
- Confusing interior and exterior angles of a polygon.

## Example: Shoelace
Find the area of the quadrilateral with vertices $(0,0)$, $(4,0)$, $(5,3)$, $(1,4)$ in that order.

### Solution
$\sum(x_iy_{i+1} - x_{i+1}y_i) = 0 + (12 - 0) + (20 - 3) + 0 = 29$, so the area is $29/2 = 14.5$.

## Example: Inside a regular hexagon
A regular hexagon has side $2$. Find the area of the triangle formed by three alternate vertices.

### Solution
Its sides are long diagonals of length $2\sqrt3$, so it is equilateral with area $\tfrac{\sqrt3}{4} \cdot 12 = 3\sqrt3$, exactly half of the hexagon's area $6\sqrt3$.

# Coordinate & Vector Geometry
> Putting a figure on axes so lengths and angles become algebra.

## Key facts
- Distance from $(x_0, y_0)$ to the line $ax + by + c = 0$: $\dfrac{|ax_0 + by_0 + c|}{\sqrt{a^2 + b^2}}$.
- A circle $x^2 + y^2 + Dx + Ey + F = 0$ has center $(-D/2, -E/2)$; complete the square to find it.
- Perpendicular lines have slopes with product $-1$; vectors $u, v$ are perpendicular when $u \cdot v = 0$.
- $\cos\theta = \dfrac{u \cdot v}{|u||v|}$, and the area of the triangle with sides $u, v$ is $\tfrac12|u_xv_y - u_yv_x|$.

## Techniques
1. **Place the figure well.** Put a vertex at the origin and a side along an axis; use symmetry.
2. **Parametrize lines** as $P + t\,v$ to find intersections.
3. **Reflect** to turn shortest broken paths into straight lines.
4. **Use vectors** for midpoints and centroids: the centroid is $(A + B + C)/3$.

## Common traps
- Heavy algebra from a bad choice of coordinates. Restart with a better placement.
- Forgetting the absolute value in the point-line distance formula.
- Assuming a point lies on an axis when nothing forces it to.

## Example: Point to line
Find the distance from $(3, 4)$ to the line $3x + 4y - 10 = 0$.

### Solution
$\dfrac{|9 + 16 - 10|}{\sqrt{9 + 16}} = \dfrac{15}{5} = 3$.

## Example: Completing the square
Find the center and radius of $x^2 + y^2 - 6x + 8y = 0$.

### Solution
$(x - 3)^2 + (y + 4)^2 = 25$: center $(3, -4)$, radius $5$. Since $(0,0)$ satisfies the equation, the circle passes through the origin.

# 3D Geometry & Solids
> Volumes, surface areas, cross-sections and distances in space.

## Key facts
- Prism or cylinder: $V = Bh$. Pyramid or cone: $V = \tfrac13 Bh$. Sphere: $V = \tfrac43\pi r^3$, $S = 4\pi r^2$.
- A box with edges $a, b, c$ has space diagonal $\sqrt{a^2 + b^2 + c^2}$.
- A regular tetrahedron with edge $s$ has height $s\sqrt{2/3}$ and volume $\dfrac{s^3}{6\sqrt2}$.
- Similar solids with length ratio $k$ have volume ratio $k^3$.

## Techniques
1. **Take a cross-section** through the key points (an axis, a diagonal) to get a 2D problem.
2. **Unfold the surface** to find shortest paths along faces.
3. **Use coordinates** with a vertex at the origin for boxes and tetrahedra.
4. **Compute volume two ways** to find a height or an inradius: $V = \tfrac13 r \cdot (\text{surface area})$ for a solid with an inscribed sphere.

## Common traps
- Forgetting the $\tfrac13$ for pyramids and cones.
- Using the slant height where the vertical height is needed.
- Missing a face when computing surface area.

## Example: A space diagonal
Find the space diagonal of a $3 \times 4 \times 12$ box.

### Solution
$\sqrt{9 + 16 + 144} = \sqrt{169} = 13$.

## Example: A regular tetrahedron
Find the volume of a regular tetrahedron with edge $6$.

### Solution
$V = \dfrac{6^3}{6\sqrt2} = \dfrac{36}{\sqrt2} = 18\sqrt2$.

# Angles & Trigonometry in Geometry
> Angle chasing and the laws of sines and cosines.

## Key facts
- Angles in a triangle sum to $180^\circ$; an exterior angle equals the sum of the two remote interior angles.
- Law of sines: $\dfrac{a}{\sin A} = \dfrac{b}{\sin B} = \dfrac{c}{\sin C} = 2R$.
- Law of cosines: $c^2 = a^2 + b^2 - 2ab\cos C$.
- Base angles of an isosceles triangle are equal; parallel lines make equal alternate angles.

## Techniques
1. **Angle chase first.** Mark every angle you can in terms of one or two unknowns.
2. **Use the law of sines** to turn angle information into ratios of sides.
3. **Use the law of cosines** when you know two sides and the included angle, or all three sides.
4. **Look for isosceles triangles** hidden by equal angles.

## Common traps
- The ambiguous case of the law of sines (two possible triangles).
- Mixing up which side is opposite which angle.
- Degree-radian confusion in calculator-free arithmetic.

## Example: Law of cosines
Two sides of a triangle are $7$ and $8$ with a $60^\circ$ angle between them. Find the third side.

### Solution
$c^2 = 49 + 64 - 2 \cdot 7 \cdot 8 \cdot \tfrac12 = 57$, so $c = \sqrt{57}$.

## Example: Circumradius from one angle
In triangle $ABC$, $BC = 10$ and $\angle A = 30^\circ$. Find the circumradius.

### Solution
By the extended law of sines, $2R = \dfrac{BC}{\sin A} = \dfrac{10}{1/2} = 20$, so $R = 10$.

# Similarity & Ratios
> Similar triangles, parallel lines and mass points: turning one ratio into another.

## Key facts
- AA similarity. Similar figures with length ratio $k$ have area ratio $k^2$ and volume ratio $k^3$.
- A line parallel to one side of a triangle cuts the other two sides proportionally.
- The midsegment of a triangle is parallel to the third side and half as long.
- Mass points: put masses at vertices so each cevian's foot is the balance point; then the ratio along a cevian is the inverse ratio of the masses at its ends.
- Menelaus and Ceva relate ratios along the sides for transversals and concurrent cevians.

## Techniques
1. **Hunt for parallel lines**; they create similar triangles.
2. **Assign masses** to answer "in what ratio does $P$ divide $AD$".
3. **Compare areas** of triangles sharing a vertex to convert between length ratios.
4. **Scale the figure** so the key length is $1$, then scale back at the end.

## Common traps
- Matching the wrong vertices of similar triangles.
- Squaring a length ratio for lengths, or forgetting to square it for areas.
- In mass points, the mass is inversely proportional to the segment on its own side.

## Example: A parallel cut
In triangle $ABC$, point $D$ on $AB$ has $AD : DB = 2 : 3$, and $DE \parallel BC$ with $E$ on $AC$. Find the ratio of the area of triangle $ADE$ to the area of triangle $ABC$.

### Solution
Triangle $ADE$ is similar to triangle $ABC$ with ratio $AD/AB = 2/5$. The area ratio is $(2/5)^2 = 4/25$.

## Example: Mass points
In triangle $ABC$, $D$ is on $BC$ with $BD : DC = 1 : 2$ and $E$ is the midpoint of $AC$. Lines $AD$ and $BE$ meet at $P$. Find $AP : PD$.

### Solution
For $BD : DC = 1 : 2$, put mass $2$ at $B$ and $1$ at $C$. For $E$ to be the midpoint of $AC$, put mass $1$ at $A$. Then $D$ carries $2 + 1 = 3$, and $AP : PD = 3 : 1$.
