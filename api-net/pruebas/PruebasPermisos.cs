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
        var peticion = new PeticionUbicar { UbicacionId = _e.Hueco("PIN 001"), Articulo = "A1", OperarioNumero = 101 };

        var error = await Assert.ThrowsAsync<ErrorNegocio>(
            () => _e.Inventario.Ubicar(Escenario.Usuario("KioskoSoldadura"), peticion));

        Assert.Equal(403, error.Estado);
        Assert.Empty(_e.Almacen.Existencias);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(999)]
    public async Task En_kiosko_hace_falta_un_numero_de_operario_valido(int? numero)
    {
        var peticion = new PeticionUbicar { UbicacionId = _e.Hueco("SOL 020"), Articulo = "A1", OperarioNumero = numero };

        var error = await Assert.ThrowsAsync<ErrorNegocio>(
            () => _e.Inventario.Ubicar(Escenario.Usuario("KioskoSoldadura"), peticion));

        Assert.Equal(400, error.Estado);
    }
}
