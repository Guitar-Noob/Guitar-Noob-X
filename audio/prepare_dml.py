import onnx,numpy as np
from onnx import helper as h,numpy_helper as nh
m=onnx.load('audio/separate.onnx')
weights={x.name:x.dims for x in m.graph.initializer}
nodes=[]
for n in m.graph.node:
 if n.op_type=='Conv':channels=weights[n.input[1]][0]
 if n.op_type!='Split':
  nodes.append(n);continue
 assert len(n.output)==2 and n.attribute[0].i==1 and channels%2==0
 for i,y in enumerate(n.output):
  index=n.name+'idx'+str(i)
  m.graph.initializer.append(nh.from_array(np.arange(i*channels//2,(i+1)*channels//2,dtype=np.int64),index))
  nodes.append(h.make_node('Gather',[n.input[0],index],[y],axis=1))
del m.graph.node[:]
m.graph.node.extend(nodes)
onnx.save(m,'audio/separate_dml.onnx')

