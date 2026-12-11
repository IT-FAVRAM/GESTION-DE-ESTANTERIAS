using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;

namespace QrUbicaciones;

public static class Celda
{
    public static TableCell Crear(MainDocumentPart parte, Ubicacion? u, int idImagen)
    {
        var celda = new TableCell(new TableCellProperties(
            new TableCellWidth { Width = Medidas.AnchoCelda.ToString(), Type = TableWidthUnitValues.Dxa },
            new TableCellVerticalAlignment { Val = TableVerticalAlignmentValues.Center }));

        if (u is null)
        {
            celda.Append(Texto("", 8, false));
            return celda;
        }

        var imagen = parte.AddImagePart(ImagePartType.Png);
        using (var flujo = new MemoryStream(GeneradorQr.Png(u.Contenido))) imagen.FeedData(flujo);

        celda.Append(Parrafo(Imagen.Crear(parte.GetIdOfPart(imagen), idImagen, u.Contenido)));
        celda.Append(Texto(u.Codigo, u.Codigo.Length > 12 ? 18 : 24, true));
        celda.Append(Texto(u.Nombre, 12, false));
        return celda;
    }

    static ParagraphProperties Centrado() => new(
        new SpacingBetweenLines { Before = "0", After = "0" },
        new Justification { Val = JustificationValues.Center });

    static Paragraph Parrafo(OpenXmlElement contenido) => new(Centrado(), new Run(contenido));

    static Paragraph Texto(string texto, int puntos, bool negrita)
    {
        var propiedades = new RunProperties(
            new RunFonts { Ascii = "Arial", HighAnsi = "Arial" },
            new FontSize { Val = (puntos * 2).ToString() });
        if (negrita) propiedades.InsertAt(new Bold(), 1);
        return new Paragraph(Centrado(), new Run(propiedades, new Text(texto)));
    }
}
