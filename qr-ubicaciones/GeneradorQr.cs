using QRCoder;

namespace QrUbicaciones;

public static class GeneradorQr
{
    public static byte[] Png(string contenido)
    {
        using var datos = new QRCodeGenerator().CreateQrCode(contenido, QRCodeGenerator.ECCLevel.M);
        return new PngByteQRCode(datos).GetGraphic(12, [0, 0, 0], [255, 255, 255], true);
    }
}
