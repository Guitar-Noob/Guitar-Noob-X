from PIL import Image,ImageDraw
import math
S=4
im=Image.new("RGBA",(256*S,256*S))
d=ImageDraw.Draw(im)
def box(x,y,w,h):return tuple(S*v for v in (x,y,x+w,y+h))
d.rounded_rectangle(box(5,5,246,246),radius=56*S,fill='#25232a')
for y in range(10,245):
 r=52
 gap=max(0,62-y,y-193)
 inset=round(62-math.sqrt(max(0,r*r-gap*gap)))
 t=y/255
 c=tuple(int(a+(b-a)*t) for a,b in zip((249,112,77),(164,40,44)))
 d.rectangle(box(inset,y,255-2*inset,1),fill=c)
cream='#fff2d9'
dark='#392632'
def pt(x,y):return (int((101+(x+y)*.7071)*S),int((156+(-x+y)*.7071)*S))
def poly(coords,c):d.polygon([pt(*p) for p in coords],fill=c)
def circle(x,y,r,c):
 a,b=pt(x,y);d.ellipse((a-r*S,b-r*S,a+r*S,b+r*S),fill=c)
circle(-28,0,57,cream)
circle(33,0,43,cream)
poly([(0,-41),(33,-41),(33,41),(0,41)],cream)
for j in (116,131,146):
 for side in [-1,1]:circle(j,side*21,5,dark)
poly([(40,-12),(102,-10),(112,-20),(155,-18),(160,0),(155,18),(112,20),(102,10),(40,12)],cream)
poly([(26,-10),(107,-7),(107,7),(26,10)],dark)
circle(7,0,28,dark)
circle(7,0,24,'#eb7755')
circle(7,0,21,dark)
poly([(-52,-25),(-42,-25),(-42,25),(-52,25)],dark)
for j in (-5,0,5):
 d.line((pt(-42,j),pt(7,j)),fill=dark,width=S*2)
for j in (120,136,150):circle(j,0,3,dark)
im.save('Desktop/GuitarNoob.ico',sizes=[(s,s) for s in (16,20,24,32,40,48,64,96,128,256)])
im.resize((128,128),Image.Resampling.LANCZOS).save('icon-preview.png')
