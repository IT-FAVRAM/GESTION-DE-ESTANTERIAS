using Wms.Servidor;
using Wms.Servidor.Avisos;
using Wms.Servidor.Erp;
using Wms.Servidor.Inventario;
using Wms.Servidor.Seguridad;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 64 * 1024);   // las peticiones son textos cortos

builder.Services.AddSeguridadWms();
builder.Services.AddDatosWms(builder.Environment, builder.Configuration);
builder.Services.AddScoped<ServicioInventario>();
builder.Services.AddScoped<ServicioRecogidas>();
builder.Services.AddHttpClient<ClienteErp>(http => http.Timeout = TimeSpan.FromSeconds(15));

var app = builder.Build();

app.UseErroresWms();
app.UseProteccionPeticiones();
app.UseAuthentication();
app.UseAuthorization();

app.MapRutasSesion();
app.MapRutasInventario();
app.MapRutasPosiblesRetiradas();
app.MapRutasRecogidas();
app.MapRutasAlertas();
app.MapRutasSuministros();
app.MapRutasErp();

app.Run();

/// <summary>Permite arrancar el servidor desde las pruebas automáticas.</summary>
public partial class Program;
