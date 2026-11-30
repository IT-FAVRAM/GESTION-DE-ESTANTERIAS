using Wms.Compartido;

namespace Wms.Pruebas;

public class PruebasEtiqueta
{
    [Theory]
    [InlineData("CL34712023 // OF25-07221")]
    [InlineData("cl34712023 | of25-7221")]
    [InlineData("  CL34712023   -   OF25-07221 ")]
    public void Lee_los_formatos_de_etiqueta_de_la_fabrica(string lectura)
    {
        Assert.Equal(("CL34712023", "OF25-07221"), Etiqueta.Leer(lectura));
    }

    [Theory]
    [InlineData("CL34712023")]
    [InlineData("")]
    [InlineData(null)]
    public void Lo_que_no_es_una_etiqueta_no_se_interpreta(string? lectura)
    {
        Assert.Null(Etiqueta.Leer(lectura));
    }

    [Theory]
    [InlineData("of26-461", "OF26-00461")]
    [InlineData("OF26--03910", "OF26-03910")]
    [InlineData("OF26 0461", "OF26-00461")]
    [InlineData("of- rechazo sedecal", "OF- RECHAZO SEDECAL")]
    [InlineData(null, "")]
    public void La_orden_se_guarda_siempre_con_la_misma_forma(string? escrita, string esperada)
    {
        Assert.Equal(esperada, Etiqueta.OrdenCanonica(escrita));
    }
}
