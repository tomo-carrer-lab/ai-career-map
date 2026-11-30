"""Offline English-to-Japanese translation using Argos Open Tech's public model."""
import hashlib
import re
import tempfile
import zipfile
from functools import lru_cache
from pathlib import Path
import subprocess

MODEL = "https://argos-net.com/v1/translate-en_ja-1_1.argosmodel"
SHA256 = "16300cc4eaa85320520cabcf433b63d01be40ef6966251de72043a083408f716"
ROOT = Path.home() / ".cache" / "orbit-careers" / "en-ja"

@lru_cache(maxsize=1)
def engine():
    import ctranslate2
    import sentencepiece
    model = ROOT / "en_ja"
    if not (model / "model/model.bin").exists():
        ROOT.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            archive = Path(tmp) / "model.zip"
            subprocess.run(["curl","--fail","--silent","--show-error","--location","--retry","2","--max-time","120",MODEL,"-o",str(archive)],check=True)
            with archive.open("rb") as stream:
                checksum = hashlib.file_digest(stream, "sha256").hexdigest()
            if checksum != SHA256:
                raise ValueError("Unexpected translation model checksum")
            with zipfile.ZipFile(archive) as package:
                for name in ("en_ja/sentencepiece.model", "en_ja/model/model.bin", "en_ja/model/shared_vocabulary.txt"):
                    package.extract(name, tmp)
            (Path(tmp) / "en_ja").rename(model)
    return (sentencepiece.SentencePieceProcessor(model_file=str(model / "sentencepiece.model")),
            ctranslate2.Translator(str(model / "model"), device="cpu", compute_type="int8", intra_threads=2))

@lru_cache(maxsize=1800)
def translate(text):
    if not text or not re.search("[a-zA-Z]{3}", text) or re.search("[ぁ-んァ-ヿ]", text):
        return text
    sp, translator = engine()
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])|\n+", text.strip())
    parts = []
    for sentence in sentences:
        tokens = sp.encode(sentence, out_type=str)
        parts.extend(tokens[i:i+140] for i in range(0, len(tokens), 140))
    translated = translator.translate_batch(parts, max_batch_size=12, beam_size=3, max_decoding_length=240)
    result = "".join(sp.decode(item.hypotheses[0]) for item in translated).strip()
    if not result:
        raise ValueError("Translation returned no text")
    return result
