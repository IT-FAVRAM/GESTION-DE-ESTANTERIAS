using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Inventario;
using Wms.Servidor.Memoria;
using Wms.Servidor.Seguridad;

namespace Wms.Pruebas;

/// <summary>Una fábrica en memoria con un operario y tres grupos, lista para probar reglas.</summary>
public class Escenario
{
    public AlmacenMemoria Almacen { get; } = new();
    public ServicioInventario Inventario { get; }
    public Acceso Acceso { get; }

    public Escenario()
    {
        CargaFabrica.Cargar(Almacen, Path.Combine(AppContext.BaseDirectory, "fabrica.json"));
        Almacen.Operarios.Add(new Operario { Numero = 101, Nombre = "Ana" });
        Almacen.GruposSeccion.Add(new GrupoSeccion { GrupoAD = "KioskoSoldadura", SeccionCodigo = "SOLDADURA" });
        Almacen.GruposSeccion.Add(new GrupoSeccion { GrupoAD = "Calidad", SeccionCodigo = "CALIDAD" });

        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Grupos:Operar:0"] = "KioskoSoldadura",
            ["Grupos:Kiosko:0"] = "KioskoSoldadura",
            ["Grupos:Calidad:0"] = "Calidad",
            ["Grupos:Carretillero:0"] = "Carretilleros",
        }).Build();

        var fabrica = new FabricaMemoria(Almacen);
        Acceso = new Acceso(new GruposAd(configuracion), fabrica);
        Inventario = new ServicioInventario(new InventarioMemoria(Almacen), fabrica, Acceso);
    }

    /// <summary>Un usuario que pertenece a los grupos indicados (ninguno = sin acceso).</summary>
    public static ClaimsPrincipal Usuario(params string[] grupos) => new(new ClaimsIdentity(
        grupos.Select(g => new Claim(ClaimTypes.Role, g)).Append(new Claim(ClaimTypes.Name, "PRUEBA\\usuario")),
        "Prueba"));

    public int Hueco(string nombre) => Almacen.Huecos.First(h => h.Nombre == nombre).Hueco.Id;
}
