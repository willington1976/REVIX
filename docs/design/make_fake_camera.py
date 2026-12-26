"""Genera un video y4m con un QR para la cámara falsa de Chromium (solo para las capturas).
Uso: python docs/design/make_fake_camera.py <salida.y4m> [payload]"""
import sys
import numpy as np
import qrcode
from PIL import Image

out = sys.argv[1]
payload = sys.argv[2] if len(sys.argv) > 2 else "REVIX:EYP:ext-pqs"
W, H = 640, 480
qr = qrcode.QRCode(border=4, box_size=10, error_correction=qrcode.constants.ERROR_CORRECT_M)
qr.add_data(payload); qr.make(fit=True)
img = qr.make_image(fill_color="black", back_color="white").convert("L").resize((420, 420), Image.NEAREST)
canvas = Image.new("L", (W, H), 255); canvas.paste(img, ((W - 420) // 2, (H - 420) // 2))
y = np.array(canvas, dtype=np.uint8)
u = np.full((H // 2, W // 2), 128, dtype=np.uint8)
frame = y.tobytes() + u.tobytes() + u.tobytes()
with open(out, "wb") as f:
    f.write(f"YUV4MPEG2 W{W} H{H} F10:1 Ip A1:1 C420jpeg\n".encode())
    for _ in range(20):
        f.write(b"FRAME\n"); f.write(frame)
print("ok", out)
