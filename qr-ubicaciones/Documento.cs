using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;

namespace QrUbicaciones;

public static class Documento
{
    public static void Crear(string ruta, IReadOnlyList<Ubicacion> ubicaciones)
    {
        using var doc = WordprocessingDocument.Create(ruta, WordprocessingDocumentType.Document);
        doc.PackageProperties.Title = "QR de ubicaciones WMS";
        doc.PackageProperties.Keywords = "Creado por Claude";
        doc.PackageProperties.Creator = "FAVRAM";

        var parte = doc.AddMainDocumentPart();
        var cuerpo = new Body();
        parte.Document = new Document(cuerpo);

        var id = 1;
        cuerpo.Append(Tabla(parte, ubicaciones, ref id));
        cuerpo.Append(ParrafoFinal());
        cuerpo.Append(Pagina());
    }

    static Table Tabla(MainDocumentPart parte, IReadOnlyList<Ubicacion> todas, ref int id)
    {
        var bordes = new TableBorders(
            Linea<TopBorder>(), Linea<LeftBorder>(), Linea<BottomBorder>(), Linea<RightBorder>(),
            Linea<InsideHorizontalBorder>(), Linea<InsideVerticalBorder>());
        var tabla = new Table(
            new TableProperties(
                new TableWidth { Width = (Medidas.AnchoCelda * Medidas.Columnas).ToString(), Type = TableWidthUnitValues.Dxa },
                bordes,
                new TableLayout { Type = TableLayoutValues.Fixed },
                new TableCellMarginDefault(
                    new TopMargin { Width = "0", Type = TableWidthUnitValues.Dxa },
                    new TableCellLeftMargin { Width = 0, Type = TableWidthValues.Dxa },
                    new BottomMargin { Width = "0", Type = TableWidthUnitValues.Dxa },
                    new TableCellRightMargin { Width = 0, Type = TableWidthValues.Dxa })),
            new TableGrid(Enumerable.Range(0, Medidas.Columnas)
                .Select(_ => new GridColumn { Width = Medidas.AnchoCelda.ToString() })));

        var filas = (todas.Count + Medidas.Columnas - 1) / Medidas.Columnas;
        for (var f = 0; f < filas; f++)
        {
            var fila = new TableRow(new TableRowProperties(
                new CantSplit(),
                new TableRowHeight { Val = (uint)Medidas.AltoCelda, HeightType = HeightRuleValues.Exact }));
            for (var c = 0; c < Medidas.Columnas; c++)
            {
                var i = f * Medidas.Columnas + c;
                fila.Append(Celda.Crear(parte, i < todas.Count ? todas[i] : null, id++));
            }
            tabla.Append(fila);
        }
        return tabla;
    }

    static Paragraph ParrafoFinal() => new(
        new ParagraphProperties(new SpacingBetweenLines { Before = "0", After = "0", Line = "20", LineRule = LineSpacingRuleValues.Exact }));

    static T Linea<T>() where T : BorderType, new() =>
        new() { Val = BorderValues.Dashed, Size = 4, Color = "A0A0A0", Space = 0 };

    static SectionProperties Pagina() => new(
        new PageSize { Width = Medidas.AnchoPagina, Height = Medidas.AltoPagina },
        new PageMargin { Top = Medidas.Margen, Bottom = Medidas.Margen, Left = (uint)Medidas.Margen, Right = (uint)Medidas.Margen, Header = 0, Footer = 0 });
}
