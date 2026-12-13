#!/usr/bin/env python3
"""Gera public/og-image.png (1200x630) a partir do ícone existente.

Check-up SEO 2026-12-13: o site só tinha o ícone quadrado 512x512 como
og:image. Esta arte usa o próprio logotipo do repo (public/icon-512.png),
o fundo azul-marinho dele e texto factual — nenhum dado, avaliação ou
promessa. Reexecutar: python3 scripts/gerar-og-image.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
LARGURA, ALTURA = 1200, 630
FUNDO = (14, 27, 52)  # fundo do próprio icon-512.png (sem caixa visível ao colar)
VERDE = (16, 185, 129)  # verde do logotipo
BRANCO = (248, 250, 252)
CINZA = (148, 163, 184)


def fonte(tamanho: int, negrito: bool = False) -> ImageFont.FreeTypeFont:
    candidatos = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if negrito
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if negrito
        else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for caminho in candidatos:
        if Path(caminho).exists():
            return ImageFont.truetype(caminho, tamanho)
    return ImageFont.load_default(size=tamanho)


def main() -> None:
    imagem = Image.new("RGB", (LARGURA, ALTURA), FUNDO)
    desenho = ImageDraw.Draw(imagem)

    # Logotipo existente, recortado no escudo (o ícone tem margem larga).
    icone = Image.open(RAIZ / "public" / "icon-512.png").convert("RGB")
    caixa = icone.getbbox()
    # getbbox inclui o fundo; recorta pela região não-fundo de verdade.
    fundo_icone = icone.getpixel((2, 2))
    mascara = Image.new("L", icone.size, 0)
    pixels = icone.load()
    mp = mascara.load()
    for y in range(icone.height):
        for x in range(icone.width):
            r, g, b = pixels[x, y]
            if abs(r - fundo_icone[0]) + abs(g - fundo_icone[1]) + abs(b - fundo_icone[2]) > 60:
                mp[x, y] = 255
    caixa = mascara.getbbox() or caixa
    escudo = icone.crop(caixa)
    altura_escudo = 380
    largura_escudo = round(escudo.width * altura_escudo / escudo.height)
    escudo = escudo.resize((largura_escudo, altura_escudo), Image.LANCZOS)
    # O fundo do ícone é quase o fundo da arte; cola direto, sem caixa visível.
    imagem.paste(escudo, (70, (ALTURA - altura_escudo) // 2))

    x_texto = 70 + largura_escudo + 55
    desenho.text((x_texto, 205), "Transparência", font=fonte(64, negrito=True), fill=BRANCO)
    largura_transp = desenho.textlength("Transparência", font=fonte(64, negrito=True))
    desenho.text((x_texto + largura_transp, 205), "BR", font=fonte(64, negrito=True), fill=VERDE)
    desenho.text(
        (x_texto, 310),
        "Quem decide, como vota\ne quanto custa.",
        font=fonte(40),
        fill=CINZA,
        spacing=10,
    )
    desenho.text(
        (x_texto, 445),
        "Dados públicos oficiais, com fonte e data.",
        font=fonte(30),
        fill=VERDE,
    )

    destino = RAIZ / "public" / "og-image.png"
    imagem.save(destino, optimize=True)
    print(f"{destino} {imagem.width}x{imagem.height} {destino.stat().st_size} bytes")


if __name__ == "__main__":
    main()
