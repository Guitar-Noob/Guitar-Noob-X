"""Render the electric guitar mark at each Windows icon size."""
from PIL import Image, ImageDraw

S = 4
ink, ivory, coral = '#211c20', '#fff1d2', '#ff5937'


def render(size):
    im = Image.new('RGBA', (256*S, 256*S))
    d = ImageDraw.Draw(im)
    simple = size <= 32
    d.rounded_rectangle((4*S, 4*S, 252*S, 252*S), 55*S, '#201d20', '#533936', 3*S)

    def pt(x, y):
        return (round(S*(89+.665*(x+y))), round(S*(166+.665*(y-x))))

    def poly(points, fill):
        d.polygon([pt(*v) for v in points], fill)

    def dot(x, y, r, fill):
        a, b = pt(x, y)
        d.ellipse((a-r*S, b-r*S, a+r*S, b+r*S), fill)

    def curve(start, *parts):
        points = [start]
        for a, b, end in parts:
            segment = [points[-1], a, b, end]
            for j in range(1, 25):
                t = j/24
                weights = [(1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3]
                points.append(tuple(sum(v*w for v, w in zip(axis, weights)) for axis in zip(*segment)))
        return points

    body = curve((-76, 0), ((-76,-61),(-35,-67),(-6,-51)),
                 ((31,-29),(59,-86),(89,-58)), ((95,-46),(49,-51),(45,-15)),
                 ((40,22),(49,31),(69,38)), ((87,60),(54,64),(20,48)),
                 ((-6,36),(-13,67),(-49,54)), ((-70,46),(-76,24),(-76,0)))
    poly(body, coral)
    if not simple:
        d.line([pt(*p) for p in body], '#ff9771', width=S*3)
        d.line([pt(*p) for p in body[102:]], '#cc3228', width=S*4)
    guard = curve((-30,-31), ((5,-23),(25,-44),(60,-50)),
                  ((34,-27),(29,15),(56,39)), ((15,20),(-31,57),(-26,28)))
    poly(guard, ivory)
    h = 14 if simple else 10
    poly([(26,-h),(176,-h),(176,h),(26,h)], ivory)
    if not simple:
        poly([(28,-8),(169,-8),(169,8),(28,8)], '#452a27')
        for x in range(36,165,13):
            d.line((pt(x,-8),pt(x,8)), '#ffcd91', width=2*S)
        for y in [-4,0,4]:
            d.line((pt(-38,y),pt(165,y)), ivory, width=S)
    poly([(150,-h),(170,-17),(200,-17),(207,-8),(202,5),(163,h+2),(150,h)], '#ffb467')
    for x in [171,184,197]:
        dot(x,-18,4,ivory)
        if not simple:
            dot(x,-8,3,ink)
    for x in ([-13,10] if simple else [-15,0,15]):
        poly([(x-4,-19),(x+4,-19),(x+4,19),(x-4,19)], ink)
    poly([(-43,-20),(-33,-20),(-33,20),(-43,20)], ink)
    if not simple:
        dot(-12,28,5,ink)
        dot(6,26,4,ink)
    return im.resize((size,size), Image.Resampling.LANCZOS)


if __name__ == '__main__':
    sizes = (16,20,24,32,40,48,64,96,128,256)
    frames = [render(n) for n in sizes]
    frames[-1].save('Desktop/GuitarNoob.ico', sizes=[im.size for im in frames], append_images=frames[:-1])
    frames[-1].save('icon-preview.png')
