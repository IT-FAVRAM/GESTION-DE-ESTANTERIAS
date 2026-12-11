using DocumentFormat.OpenXml.Wordprocessing;
using A = DocumentFormat.OpenXml.Drawing;
using DW = DocumentFormat.OpenXml.Drawing.Wordprocessing;
using PIC = DocumentFormat.OpenXml.Drawing.Pictures;

namespace QrUbicaciones;

public static class Imagen
{
    public static Drawing Crear(string idRelacion, int id, string descripcion)
    {
        var lado = Medidas.LadoQrEmu;
        return new Drawing(new DW.Inline(
            new DW.Extent { Cx = lado, Cy = lado },
            new DW.DocProperties { Id = (uint)id, Name = $"QR {id}", Description = descripcion },
            new A.Graphic(new A.GraphicData(new PIC.Picture(
                new PIC.NonVisualPictureProperties(
                    new PIC.NonVisualDrawingProperties { Id = (uint)id, Name = $"qr{id}.png" },
                    new PIC.NonVisualPictureDrawingProperties()),
                new PIC.BlipFill(new A.Blip { Embed = idRelacion }, new A.Stretch(new A.FillRectangle())),
                new PIC.ShapeProperties(
                    new A.Transform2D(new A.Offset { X = 0, Y = 0 }, new A.Extents { Cx = lado, Cy = lado }),
                    new A.PresetGeometry(new A.AdjustValueList()) { Preset = A.ShapeTypeValues.Rectangle })))
            { Uri = "http://schemas.openxmlformats.org/drawingml/2006/picture" })));
    }
}
