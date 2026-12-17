# AI models served by Sarva

These files run in the visitor's browser with ONNX Runtime. Nothing is sent to a server.

| File | Used by | Source | Licence |
|---|---|---|---|
| swin2sr-lightweight-x2.onnx | Upscale Image | https://huggingface.co/Xenova/swin2SR-lightweight-x2-64 (onnx/model.onnx), converted from https://huggingface.co/caidas/swin2SR-lightweight-x2-64 (Swin2SR, Conde et al. 2022) | Apache-2.0 |
| u2netp.onnx | Remove Background | https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx (U²-Net small, from https://github.com/xuebinqin/U-2-Net) | Apache-2.0 |
| whisper-base/ (config, tokenizer, onnx/encoder_model_quantized.onnx, onnx/decoder_model_merged_quantized.onnx) | Speech to Text, Subtitle Generator | https://huggingface.co/onnx-community/whisper-base (8-bit ONNX export of https://huggingface.co/openai/whisper-base, Radford et al. 2022) | Apache-2.0 (export), MIT (original Whisper weights) |
