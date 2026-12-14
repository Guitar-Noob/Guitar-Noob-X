"""Export the convolutional heads of the bundled pitch model to ncnn."""
from pathlib import Path
import onnx
from onnx import numpy_helper
base=Path(__file__).resolve().parent
model=onnx.load(base/'pitch.onnx')
g=model.graph
nodes=g.node
assert len(nodes)==248 and nodes[229].op_type=='Transpose'
weights={v.name:numpy_helper.to_array(v) for v in g.initializer}
lines=['Input features 0 1 features','Split fork 1 2 features a b']
with (base/'head.bin').open('wb') as stream:
    def conv(index,src,dst,activation):
        op=nodes[index]
        assert op.op_type=='Conv'
        w,b=[weights[key] for key in op.input[1:]]
        attrs={a.name:list(a.ints) for a in op.attribute}
        sh,sw=attrs['strides']
        ph,pw,_,_=attrs['pads']
        out,_,h,width=w.shape
        lines.append(f'Convolution layer{index} 1 1 {src} {dst} 0={out} 1={width} 11={h} 3={sw} 13={sh} 4={pw} 14={ph} 5=1 6={w.size} 9={activation}')
        stream.write(bytes(4)+w.astype('<f4').tobytes()+b.astype('<f4').tobytes())
    conv(231,'a','hidden',1)
    conv(233,'hidden','contour',4)
    conv(238,'contour','note_hidden',1)
    conv(240,'note_hidden','notes',4)
    lines.append('Split note_split 1 2 notes act branch')
    conv(230,'b','attack',1)
    lines.append('Concat merge 2 1 branch attack joined 0=0')
    conv(245,'joined','onsets',4)
(base/'head.param').write_text('7767517\n10 12\n'+'\n'.join(lines)+'\n',encoding='ascii')
onnx.utils.extract_model(str(base/'pitch.onnx'),str(base/'features.onnx'),[g.input[0].name],[nodes[229].output[0]])
