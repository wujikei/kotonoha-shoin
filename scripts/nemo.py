from pathlib import Path
import sys

work = Path('.work/vox')
sys.path.insert(0, str((work / 'py').resolve()))
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

rt = Onnxruntime.load_once(filename=str((work/'voicevox_onnxruntime-win-x64-1.17.3/lib'/Onnxruntime.LIB_RECOMMENDED_VERSIONED_FILENAME).resolve()))
engine = Synthesizer(rt, OpenJtalk(str((work/'open_jtalk_dic_utf_8-1.11').resolve())), acceleration_mode='CPU', cpu_num_threads=2)
with VoiceModelFile.open(str((work/'n0.vvm').resolve())) as model:
    engine.load_voice_model(model)

def query(job):
    if job['kana']:
        return engine.create_audio_query_from_kana(job['kana'], job['voice'])
    return engine.create_audio_query(job['text'], job['voice'])
