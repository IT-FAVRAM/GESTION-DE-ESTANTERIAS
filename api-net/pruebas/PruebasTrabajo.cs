using Microsoft.Extensions.Logging.Abstractions;
using Wms.Servidor.Datos;
using Wms.Servidor.Sql;
using static Wms.Pruebas.ErpFalso;

namespace Wms.Pruebas;

/// <summary>Quién trabaja cada OF según Solmicro (falso): abierto, aproximado, ERP caído.</summary>
public sealed class PruebasTrabajo : BaseSqlitePrueba
{
    private readonly ErpFalso _erp = new();

    private TrabajoSql Trabajo() => new(Bd, new ActualizaTrabajo(Bd, _erp), NullLogger<TrabajoSql>.Instance);

    [Fact]
    public async Task Con_un_fichaje_abierto_el_operario_es_ese_y_no_es_aproximado()
    {
        _erp.Fichajes.Add(Fichar(-1, "007", DateTime.Now.AddHours(-2), null));

        Assert.Equal(new Trabajador { Operario = "007", Aproximado = false }, await Trabajo().DeOrden("OF26-00001"));
    }

    [Fact]
    public async Task Sin_fichaje_abierto_se_usa_el_ultimo_que_ficho_como_aproximado()
    {
        _erp.Fichajes.Add(Fichar(1, "031", DateTime.Now.AddDays(-2), DateTime.Now.AddDays(-2).AddHours(3)));
        _erp.Fichajes.Add(Fichar(2, "067", DateTime.Now.AddDays(-1), DateTime.Now.AddDays(-1).AddHours(3)));
        _erp.Fichajes.Add(Fichar(3, "158", DateTime.Now.AddDays(-30), null));   // abierto hace un mes: un olvido

        Assert.Equal(new Trabajador { Operario = "067", Aproximado = true }, await Trabajo().DeOrden("OF26-00001"));
    }

    [Fact]
    public async Task El_fichaje_abierto_que_se_cierra_deja_de_ser_el_operario_actual()
    {
        var trabajo = Trabajo();
        _erp.Fichajes.Add(Fichar(-5, "007", DateTime.Now.AddHours(-1), null));
        Assert.False((await trabajo.DeOrden("OF26-00001"))!.Aproximado);

        _erp.Fichajes.Clear();   // en Solmicro el abierto del MES pasa a tbOFControl ya cerrado
        _erp.Fichajes.Add(Fichar(100, "007", DateTime.Now.AddHours(-1), DateTime.Now.AddMinutes(-5)));
        await new ActualizaTrabajo(Bd, _erp).Actualizar(["OF26-00001"]);

        Assert.Equal(1, await Bd.Uno<int>("SELECT COUNT(*) FROM Trabajo"));
        Assert.True((await trabajo.DeOrden("OF26-00001"))!.Aproximado);
    }

    [Fact]
    public async Task Una_OF_ya_leida_no_vuelve_a_consultar_al_ERP()
    {
        var trabajo = Trabajo();
        _erp.Fichajes.Add(Fichar(1, "007", DateTime.Now.AddHours(-1), null));
        await trabajo.DeOrden("OF26-00001");
        await trabajo.DeOrden("OF26-00001");

        Assert.Equal(1, _erp.Consultas);
        Assert.Null(await trabajo.DeOrden("OF26-99999"));
    }
}
