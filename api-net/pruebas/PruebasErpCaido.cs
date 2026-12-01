using Microsoft.Extensions.Logging.Abstractions;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>Si Solmicro falla o le llega algo raro, el WMS sigue funcionando y no insiste.</summary>
public sealed class PruebasErpCaido : BaseSqlitePrueba
{
    private readonly ErpFalso _erp = new();

    private TrabajoSql Trabajo() => new(Bd, new ActualizaTrabajo(Bd, _erp), NullLogger<TrabajoSql>.Instance);

    [Fact]
    public async Task Si_el_ERP_falla_no_se_rompe_la_operacion_y_no_se_insiste_cada_vez()
    {
        var trabajo = Trabajo();
        _erp.Caido = true;

        Assert.Null(await trabajo.DeOrden("OF26-12345"));
        Assert.Null(await trabajo.DeOrden("OF26-12345"));

        Assert.Equal(1, _erp.Consultas);   // recuerda que no hay nada y no vuelve al ERP durante unos minutos
    }

    [Fact]
    public async Task Un_texto_que_no_es_una_OF_nunca_consulta_al_ERP()
    {
        Assert.Null(await Trabajo().DeOrden("hola; DROP TABLE"));
        Assert.Equal(0, _erp.Consultas);
    }
}
