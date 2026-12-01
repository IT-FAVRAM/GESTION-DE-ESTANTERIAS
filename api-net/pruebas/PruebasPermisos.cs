using Wms.Servidor.Datos;
using Wms.Compartido;
using Wms.Servidor.Seguridad;

namespace Wms.Pruebas;

public class PruebasPermisos
{
    private readonly Escenario _e = new();

    [Fact]
    public async Task Quien_no_esta_en_ningun_grupo_no_puede_nada()
    {
        var sesion = await _e.Acceso.SesionDe(Escenario.Usuario());

        Assert.Empty(sesion.Permisos);
        Assert.Empty(sesion.Secciones);
    }

    [Fact]
    public async Task El_kiosko_solo_opera_en_su_seccion()
    {
        var sesion = await _e.Acceso.SesionDe(Escenario.Usuario("KioskoSoldadura"));

        Assert.Equal(["SOLDADURA"], sesion.Secciones);
        Assert.True(sesion.Puede(Permisos.Lectura));
    }

    [Fact]
    public async Task El_carretillero_opera_en_toda_la_fabrica()
    {
        var sesion = await _e.Acceso.SesionDe(Escenario.Usuario("Carretilleros"));

        Assert.Equal(10, sesion.Secciones.Length);
        Assert.True(sesion.AtiendeRecogidas);
    }

    [Fact]
    public async Task Ubicar_fuera_de_la_seccion_propia_se_rechaza()
    {
        var peticion = new PeticionUbicar { UbicacionId = _e.Hueco("PIN 001"), Articulo = "A1" };

        var error = await Assert.ThrowsAsync<ErrorNegocio>(
            () => _e.Inventario.Ubicar(Escenario.Usuario("KioskoSoldadura"), peticion));

        Assert.Equal(403, error.Estado);
        Assert.Empty(_e.Almacen.Existencias);
    }

    [Fact]
    public async Task El_operario_sale_de_los_fichajes_de_Solmicro_sin_teclearlo()
    {
        _e.Almacen.Trabajadores["OF26-00001"] = new Trabajador { Operario = "007" };
        var peticion = new PeticionUbicar { UbicacionId = _e.Hueco("SOL 020"), Articulo = "A1", Orden = "OF26-00001" };

        await _e.Inventario.Ubicar(Escenario.Usuario("KioskoSoldadura"), peticion);

        var movimiento = Assert.Single(_e.Almacen.Movimientos);
        Assert.Equal("007", movimiento.Operario);
        Assert.False(movimiento.OperarioAproximado);
    }

    [Fact]
    public async Task Sin_fichaje_la_operacion_se_hace_igual_y_queda_sin_operario()
    {
        var peticion = new PeticionUbicar { UbicacionId = _e.Hueco("SOL 020"), Articulo = "A1", Orden = "OF26-99999" };

        await _e.Inventario.Ubicar(Escenario.Usuario("KioskoSoldadura"), peticion);

        Assert.Null(Assert.Single(_e.Almacen.Movimientos).Operario);
    }
}
