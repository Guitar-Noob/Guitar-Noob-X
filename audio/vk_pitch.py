import numpy as np
import ncnn
from pathlib import Path

class Pitch:
    def __init__(self,features):
        if not ncnn.get_gpu_count():
            raise RuntimeError('Vulkan unavailable')
        self.features=features
        net=self.net=ncnn.Net()
        net.opt.use_vulkan_compute=True
        net.opt.use_fp16_storage=False
        net.opt.use_fp16_packed=False
        net.opt.use_fp16_arithmetic=False
        base=Path(__file__).parent
        if net.load_param(str(base/'head.param')) or net.load_model(str(base/'head.bin')) or not net.opt.use_vulkan_compute:
            raise RuntimeError('Vulkan initialization failed')

    def get_inputs(self):
        return self.features.get_inputs()

    def run(self,outputs,inputs):
        feats=self.features.run(None,inputs)[0]
        result=[[],[]]
        for frame in feats:
            with self.net.create_extractor() as ex:
                mat=ncnn.Mat(np.ascontiguousarray(frame)).clone()
                if ex.input('features',mat):raise ValueError('Invalid feature tensor')
                for rows,name in zip(result,('act','onsets')):
                    code,y=ex.extract(name)
                    if code:raise RuntimeError('Inference failed')
                    rows.append(np.array(y,copy=True).reshape(172,88))
        return [np.stack(rows) for rows in result]
