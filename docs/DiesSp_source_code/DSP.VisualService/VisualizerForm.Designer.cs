namespace DSP.VisualService
{
  partial class VisualizerForm
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      this.components = new System.ComponentModel.Container();
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(VisualizerForm));
      this.labelTitle = new System.Windows.Forms.Label();
      this.panelKeyboard = new System.Windows.Forms.Panel();
      this.tbKeyboardX = new System.Windows.Forms.TextBox();
      this.tbKeyboardY = new System.Windows.Forms.TextBox();
      this.panelMain = new System.Windows.Forms.Panel();
      this.panelMarkerPoints = new System.Windows.Forms.Panel();
      this.lvMarkers = new System.Windows.Forms.ListView();
      this.colMarkerX = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.colMarkerY = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.panelMarkerHeader = new System.Windows.Forms.Panel();
      this.labelMarkers = new System.Windows.Forms.Label();
      this.panelAcsSeriesList = new System.Windows.Forms.Panel();
      this.lvSeries = new System.Windows.Forms.ListView();
      this.colSeries = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.colMousePoint = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.colFixedPoint = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.colKeyboardPoint = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.imgColors = new System.Windows.Forms.ImageList(this.components);
      this.panelListHeader = new System.Windows.Forms.Panel();
      this.labelAcsSeries = new System.Windows.Forms.Label();
      this.panelUpDown = new System.Windows.Forms.Panel();
      this.btDown = new System.Windows.Forms.Button();
      this.btUp = new System.Windows.Forms.Button();
      this.panelTools = new System.Windows.Forms.FlowLayoutPanel();
      this.panelImage = new System.Windows.Forms.Panel();
      this.btSaveImage = new System.Windows.Forms.Button();
      this.btCopyImage = new System.Windows.Forms.Button();
      this.panelLook = new System.Windows.Forms.Panel();
      this.rbLookRaised = new System.Windows.Forms.RadioButton();
      this.rbLookCascade = new System.Windows.Forms.RadioButton();
      this.rbLookJoin = new System.Windows.Forms.RadioButton();
      this.panelFilling = new System.Windows.Forms.Panel();
      this.rbFillingColor = new System.Windows.Forms.RadioButton();
      this.rbFillingNone = new System.Windows.Forms.RadioButton();
      this.rbFillingBackColor = new System.Windows.Forms.RadioButton();
      this.panelControl = new System.Windows.Forms.Panel();
      this.btScaleUp = new System.Windows.Forms.Button();
      this.btSeriesDown = new System.Windows.Forms.Button();
      this.btScaleDown = new System.Windows.Forms.Button();
      this.btSeriesUp = new System.Windows.Forms.Button();
      this.panelNavigate = new System.Windows.Forms.Panel();
      this.btStepLeft = new System.Windows.Forms.Button();
      this.btStepRight = new System.Windows.Forms.Button();
      this.btTenStepsLeft = new System.Windows.Forms.Button();
      this.btTenStepsRight = new System.Windows.Forms.Button();
      this.btEnd = new System.Windows.Forms.Button();
      this.btHome = new System.Windows.Forms.Button();
      this.panelMarkers = new System.Windows.Forms.Panel();
      this.chbMarkers = new System.Windows.Forms.CheckBox();
      this.rbMarkerNone = new System.Windows.Forms.RadioButton();
      this.rbMarkerBand1 = new System.Windows.Forms.RadioButton();
      this.rbMarkerRow = new System.Windows.Forms.RadioButton();
      this.rbMarkerBand2 = new System.Windows.Forms.RadioButton();
      this.panelTitle = new System.Windows.Forms.Panel();
      this.panelSeriesColor = new System.Windows.Forms.Panel();
      this.chbSeriesColor = new System.Windows.Forms.CheckBox();
      this.panelMouse = new System.Windows.Forms.Panel();
      this.tbMouseX = new System.Windows.Forms.TextBox();
      this.tbMouseY = new System.Windows.Forms.TextBox();
      this.chbSettings = new System.Windows.Forms.CheckBox();
      this.panelFixed = new System.Windows.Forms.Panel();
      this.tbFixedX = new System.Windows.Forms.TextBox();
      this.tbFixedY = new System.Windows.Forms.TextBox();
      this.panelButtons = new System.Windows.Forms.Panel();
      this.btMinimize = new System.Windows.Forms.Button();
      this.btClose = new System.Windows.Forms.Button();
      this.timerButtons = new System.Windows.Forms.Timer(this.components);
      this.toolTip = new System.Windows.Forms.ToolTip(this.components);
      this.pbMouseCol = new System.Windows.Forms.PictureBox();
      this.pbKeyboardCol = new System.Windows.Forms.PictureBox();
      this.pbFixedCol = new System.Windows.Forms.PictureBox();
      this.chart = new Steema.TeeChart.TChart();
      this.cursorMouse = new Steema.TeeChart.Tools.CursorTool();
      this.cursorKeyboard = new Steema.TeeChart.Tools.CursorTool();
      this.cursorFixed = new Steema.TeeChart.Tools.CursorTool();
      this.chbMainCursor = new System.Windows.Forms.CheckBox();
      this.pbMouse = new System.Windows.Forms.PictureBox();
      this.pbKeyboard = new System.Windows.Forms.PictureBox();
      this.pbFixed = new System.Windows.Forms.PictureBox();
      this.pbIcon = new System.Windows.Forms.PictureBox();
      this.panelKeyboard.SuspendLayout();
      this.panelMain.SuspendLayout();
      this.panelMarkerPoints.SuspendLayout();
      this.panelMarkerHeader.SuspendLayout();
      this.panelAcsSeriesList.SuspendLayout();
      this.panelListHeader.SuspendLayout();
      this.panelUpDown.SuspendLayout();
      this.panelTools.SuspendLayout();
      this.panelImage.SuspendLayout();
      this.panelLook.SuspendLayout();
      this.panelFilling.SuspendLayout();
      this.panelControl.SuspendLayout();
      this.panelNavigate.SuspendLayout();
      this.panelMarkers.SuspendLayout();
      this.panelTitle.SuspendLayout();
      this.panelSeriesColor.SuspendLayout();
      this.panelMouse.SuspendLayout();
      this.panelFixed.SuspendLayout();
      this.panelButtons.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.pbMouseCol)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbKeyboardCol)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbFixedCol)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbMouse)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbKeyboard)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbFixed)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbIcon)).BeginInit();
      this.SuspendLayout();
      // 
      // labelTitle
      // 
      this.labelTitle.AutoSize = true;
      this.labelTitle.Font = new System.Drawing.Font("Microsoft Sans Serif", 9F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
      this.labelTitle.Location = new System.Drawing.Point(53, 6);
      this.labelTitle.Name = "labelTitle";
      this.labelTitle.Size = new System.Drawing.Size(68, 15);
      this.labelTitle.TabIndex = 1;
      this.labelTitle.Text = "Заголовок";
      // 
      // panelKeyboard
      // 
      this.panelKeyboard.Controls.Add(this.pbKeyboard);
      this.panelKeyboard.Controls.Add(this.tbKeyboardX);
      this.panelKeyboard.Controls.Add(this.tbKeyboardY);
      this.panelKeyboard.Dock = System.Windows.Forms.DockStyle.Right;
      this.panelKeyboard.Location = new System.Drawing.Point(387, 0);
      this.panelKeyboard.Name = "panelKeyboard";
      this.panelKeyboard.Size = new System.Drawing.Size(130, 27);
      this.panelKeyboard.TabIndex = 4;
      // 
      // tbKeyboardX
      // 
      this.tbKeyboardX.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbKeyboardX.Location = new System.Drawing.Point(19, 3);
      this.tbKeyboardX.Name = "tbKeyboardX";
      this.tbKeyboardX.Size = new System.Drawing.Size(55, 20);
      this.tbKeyboardX.TabIndex = 0;
      this.tbKeyboardX.KeyDown += new System.Windows.Forms.KeyEventHandler(this.textBox_KeyDown);
      // 
      // tbKeyboardY
      // 
      this.tbKeyboardY.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbKeyboardY.Location = new System.Drawing.Point(74, 3);
      this.tbKeyboardY.Name = "tbKeyboardY";
      this.tbKeyboardY.ReadOnly = true;
      this.tbKeyboardY.Size = new System.Drawing.Size(55, 20);
      this.tbKeyboardY.TabIndex = 1;
      // 
      // panelMain
      // 
      this.panelMain.Controls.Add(this.panelAcsSeriesList);
      this.panelMain.Controls.Add(this.panelMarkerPoints);
      this.panelMain.Controls.Add(this.chart);
      this.panelMain.Controls.Add(this.panelTools);
      this.panelMain.Controls.Add(this.panelTitle);
      this.panelMain.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelMain.Location = new System.Drawing.Point(0, 0);
      this.panelMain.Name = "panelMain";
      this.panelMain.Size = new System.Drawing.Size(704, 202);
      this.panelMain.TabIndex = 3;
      // 
      // panelMarkerPoints
      // 
      this.panelMarkerPoints.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Right)));
      this.panelMarkerPoints.BackColor = System.Drawing.SystemColors.InactiveCaption;
      this.panelMarkerPoints.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelMarkerPoints.Controls.Add(this.lvMarkers);
      this.panelMarkerPoints.Controls.Add(this.panelMarkerHeader);
      this.panelMarkerPoints.Location = new System.Drawing.Point(528, 97);
      this.panelMarkerPoints.Margin = new System.Windows.Forms.Padding(0);
      this.panelMarkerPoints.Name = "panelMarkerPoints";
      this.panelMarkerPoints.Size = new System.Drawing.Size(174, 103);
      this.panelMarkerPoints.TabIndex = 6;
      this.panelMarkerPoints.Visible = false;
      // 
      // lvMarkers
      // 
      this.lvMarkers.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvMarkers.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.colMarkerX,
            this.colMarkerY});
      this.lvMarkers.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvMarkers.GridLines = true;
      this.lvMarkers.HeaderStyle = System.Windows.Forms.ColumnHeaderStyle.None;
      this.lvMarkers.LabelWrap = false;
      this.lvMarkers.Location = new System.Drawing.Point(0, 20);
      this.lvMarkers.MultiSelect = false;
      this.lvMarkers.Name = "lvMarkers";
      this.lvMarkers.ShowGroups = false;
      this.lvMarkers.Size = new System.Drawing.Size(172, 81);
      this.lvMarkers.TabIndex = 0;
      this.lvMarkers.UseCompatibleStateImageBehavior = false;
      this.lvMarkers.View = System.Windows.Forms.View.Details;
      // 
      // colMarkerX
      // 
      this.colMarkerX.Text = "";
      this.colMarkerX.Width = 70;
      // 
      // colMarkerY
      // 
      this.colMarkerY.Text = "";
      this.colMarkerY.Width = 70;
      // 
      // panelMarkerHeader
      // 
      this.panelMarkerHeader.Controls.Add(this.labelMarkers);
      this.panelMarkerHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelMarkerHeader.Location = new System.Drawing.Point(0, 0);
      this.panelMarkerHeader.Name = "panelMarkerHeader";
      this.panelMarkerHeader.Size = new System.Drawing.Size(172, 20);
      this.panelMarkerHeader.TabIndex = 1;
      // 
      // labelMarkers
      // 
      this.labelMarkers.AutoSize = true;
      this.labelMarkers.Location = new System.Drawing.Point(5, 4);
      this.labelMarkers.Name = "labelMarkers";
      this.labelMarkers.Size = new System.Drawing.Size(54, 13);
      this.labelMarkers.TabIndex = 0;
      this.labelMarkers.Text = "Маркеры";
      // 
      // panelAcsSeriesList
      // 
      this.panelAcsSeriesList.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Right)));
      this.panelAcsSeriesList.BackColor = System.Drawing.SystemColors.InactiveCaption;
      this.panelAcsSeriesList.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelAcsSeriesList.Controls.Add(this.lvSeries);
      this.panelAcsSeriesList.Controls.Add(this.panelListHeader);
      this.panelAcsSeriesList.Controls.Add(this.panelUpDown);
      this.panelAcsSeriesList.Location = new System.Drawing.Point(205, 121);
      this.panelAcsSeriesList.Margin = new System.Windows.Forms.Padding(0);
      this.panelAcsSeriesList.Name = "panelAcsSeriesList";
      this.panelAcsSeriesList.Size = new System.Drawing.Size(497, 79);
      this.panelAcsSeriesList.TabIndex = 5;
      this.panelAcsSeriesList.Visible = false;
      // 
      // lvSeries
      // 
      this.lvSeries.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvSeries.CheckBoxes = true;
      this.lvSeries.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.colSeries,
            this.colMousePoint,
            this.colFixedPoint,
            this.colKeyboardPoint});
      this.lvSeries.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvSeries.GridLines = true;
      this.lvSeries.HeaderStyle = System.Windows.Forms.ColumnHeaderStyle.None;
      this.lvSeries.LabelWrap = false;
      this.lvSeries.Location = new System.Drawing.Point(27, 20);
      this.lvSeries.MultiSelect = false;
      this.lvSeries.Name = "lvSeries";
      this.lvSeries.ShowGroups = false;
      this.lvSeries.ShowItemToolTips = true;
      this.lvSeries.Size = new System.Drawing.Size(468, 57);
      this.lvSeries.SmallImageList = this.imgColors;
      this.lvSeries.TabIndex = 1;
      this.lvSeries.UseCompatibleStateImageBehavior = false;
      this.lvSeries.View = System.Windows.Forms.View.Details;
      this.lvSeries.ItemChecked += new System.Windows.Forms.ItemCheckedEventHandler(this.lvSeries_ItemChecked);
      this.lvSeries.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvSeries_KeyDown);
      // 
      // colSeries
      // 
      this.colSeries.Text = "";
      this.colSeries.Width = 230;
      // 
      // colMousePoint
      // 
      this.colMousePoint.Text = "";
      this.colMousePoint.Width = 70;
      // 
      // colFixedPoint
      // 
      this.colFixedPoint.Text = "";
      this.colFixedPoint.Width = 70;
      // 
      // colKeyboardPoint
      // 
      this.colKeyboardPoint.Text = "";
      this.colKeyboardPoint.Width = 70;
      // 
      // imgColors
      // 
      this.imgColors.ColorDepth = System.Windows.Forms.ColorDepth.Depth8Bit;
      this.imgColors.ImageSize = new System.Drawing.Size(16, 16);
      this.imgColors.TransparentColor = System.Drawing.Color.Transparent;
      // 
      // panelListHeader
      // 
      this.panelListHeader.Controls.Add(this.labelAcsSeries);
      this.panelListHeader.Controls.Add(this.pbMouseCol);
      this.panelListHeader.Controls.Add(this.pbKeyboardCol);
      this.panelListHeader.Controls.Add(this.pbFixedCol);
      this.panelListHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelListHeader.Location = new System.Drawing.Point(27, 0);
      this.panelListHeader.Name = "panelListHeader";
      this.panelListHeader.Size = new System.Drawing.Size(468, 20);
      this.panelListHeader.TabIndex = 0;
      // 
      // labelAcsSeries
      // 
      this.labelAcsSeries.AutoSize = true;
      this.labelAcsSeries.Location = new System.Drawing.Point(5, 4);
      this.labelAcsSeries.Name = "labelAcsSeries";
      this.labelAcsSeries.Size = new System.Drawing.Size(54, 13);
      this.labelAcsSeries.TabIndex = 0;
      this.labelAcsSeries.Text = "Акустика";
      // 
      // panelUpDown
      // 
      this.panelUpDown.Controls.Add(this.btDown);
      this.panelUpDown.Controls.Add(this.btUp);
      this.panelUpDown.Dock = System.Windows.Forms.DockStyle.Left;
      this.panelUpDown.Location = new System.Drawing.Point(0, 0);
      this.panelUpDown.Name = "panelUpDown";
      this.panelUpDown.Padding = new System.Windows.Forms.Padding(1);
      this.panelUpDown.Size = new System.Drawing.Size(27, 77);
      this.panelUpDown.TabIndex = 0;
      // 
      // btDown
      // 
      this.btDown.BackColor = System.Drawing.SystemColors.Control;
      this.btDown.Dock = System.Windows.Forms.DockStyle.Bottom;
      this.btDown.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btDown.Location = new System.Drawing.Point(1, 51);
      this.btDown.Name = "btDown";
      this.btDown.Size = new System.Drawing.Size(25, 25);
      this.btDown.TabIndex = 1;
      this.btDown.UseVisualStyleBackColor = false;
      this.btDown.Click += new System.EventHandler(this.btDown_Click);
      // 
      // btUp
      // 
      this.btUp.BackColor = System.Drawing.SystemColors.Control;
      this.btUp.Dock = System.Windows.Forms.DockStyle.Top;
      this.btUp.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btUp.Location = new System.Drawing.Point(1, 1);
      this.btUp.Name = "btUp";
      this.btUp.Size = new System.Drawing.Size(25, 25);
      this.btUp.TabIndex = 0;
      this.btUp.UseVisualStyleBackColor = false;
      this.btUp.Click += new System.EventHandler(this.btUp_Click);
      // 
      // panelTools
      // 
      this.panelTools.AutoSize = true;
      this.panelTools.AutoSizeMode = System.Windows.Forms.AutoSizeMode.GrowAndShrink;
      this.panelTools.Controls.Add(this.panelImage);
      this.panelTools.Controls.Add(this.panelLook);
      this.panelTools.Controls.Add(this.panelFilling);
      this.panelTools.Controls.Add(this.panelControl);
      this.panelTools.Controls.Add(this.panelNavigate);
      this.panelTools.Controls.Add(this.panelMarkers);
      this.panelTools.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelTools.Location = new System.Drawing.Point(0, 29);
      this.panelTools.Margin = new System.Windows.Forms.Padding(0, 0, 1, 0);
      this.panelTools.Name = "panelTools";
      this.panelTools.Size = new System.Drawing.Size(704, 29);
      this.panelTools.TabIndex = 2;
      this.panelTools.Visible = false;
      // 
      // panelImage
      // 
      this.panelImage.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelImage.Controls.Add(this.btSaveImage);
      this.panelImage.Controls.Add(this.btCopyImage);
      this.panelImage.Location = new System.Drawing.Point(0, 0);
      this.panelImage.Margin = new System.Windows.Forms.Padding(0);
      this.panelImage.Name = "panelImage";
      this.panelImage.Size = new System.Drawing.Size(60, 29);
      this.panelImage.TabIndex = 0;
      // 
      // btSaveImage
      // 
      this.btSaveImage.FlatAppearance.BorderSize = 0;
      this.btSaveImage.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btSaveImage.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btSaveImage.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btSaveImage.Location = new System.Drawing.Point(2, 1);
      this.btSaveImage.Name = "btSaveImage";
      this.btSaveImage.Size = new System.Drawing.Size(25, 25);
      this.btSaveImage.TabIndex = 0;
      this.toolTip.SetToolTip(this.btSaveImage, "Сохранить изображение");
      this.btSaveImage.UseVisualStyleBackColor = true;
      this.btSaveImage.Click += new System.EventHandler(this.btSaveImage_Click);
      // 
      // btCopyImage
      // 
      this.btCopyImage.FlatAppearance.BorderSize = 0;
      this.btCopyImage.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btCopyImage.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btCopyImage.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btCopyImage.Location = new System.Drawing.Point(30, 1);
      this.btCopyImage.Name = "btCopyImage";
      this.btCopyImage.Size = new System.Drawing.Size(25, 25);
      this.btCopyImage.TabIndex = 1;
      this.toolTip.SetToolTip(this.btCopyImage, "Копировать изображение");
      this.btCopyImage.UseVisualStyleBackColor = true;
      // 
      // panelLook
      // 
      this.panelLook.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelLook.Controls.Add(this.rbLookRaised);
      this.panelLook.Controls.Add(this.rbLookCascade);
      this.panelLook.Controls.Add(this.rbLookJoin);
      this.panelLook.Location = new System.Drawing.Point(60, 0);
      this.panelLook.Margin = new System.Windows.Forms.Padding(0);
      this.panelLook.Name = "panelLook";
      this.panelLook.Size = new System.Drawing.Size(88, 29);
      this.panelLook.TabIndex = 1;
      // 
      // rbLookRaised
      // 
      this.rbLookRaised.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbLookRaised.Enabled = false;
      this.rbLookRaised.FlatAppearance.BorderSize = 0;
      this.rbLookRaised.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbLookRaised.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbLookRaised.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbLookRaised.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbLookRaised.Location = new System.Drawing.Point(58, 1);
      this.rbLookRaised.Name = "rbLookRaised";
      this.rbLookRaised.Size = new System.Drawing.Size(25, 25);
      this.rbLookRaised.TabIndex = 2;
      this.toolTip.SetToolTip(this.rbLookRaised, "Поднятый вид");
      this.rbLookRaised.UseVisualStyleBackColor = true;
      this.rbLookRaised.CheckedChanged += new System.EventHandler(this.rbLook_CheckedChanged);
      // 
      // rbLookCascade
      // 
      this.rbLookCascade.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbLookCascade.FlatAppearance.BorderSize = 0;
      this.rbLookCascade.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbLookCascade.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbLookCascade.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbLookCascade.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbLookCascade.Location = new System.Drawing.Point(2, 1);
      this.rbLookCascade.Name = "rbLookCascade";
      this.rbLookCascade.Size = new System.Drawing.Size(25, 25);
      this.rbLookCascade.TabIndex = 0;
      this.toolTip.SetToolTip(this.rbLookCascade, "Трехмерный вид");
      this.rbLookCascade.UseVisualStyleBackColor = true;
      this.rbLookCascade.CheckedChanged += new System.EventHandler(this.rbLook_CheckedChanged);
      // 
      // rbLookJoin
      // 
      this.rbLookJoin.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbLookJoin.Checked = true;
      this.rbLookJoin.FlatAppearance.BorderSize = 0;
      this.rbLookJoin.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbLookJoin.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbLookJoin.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbLookJoin.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbLookJoin.Location = new System.Drawing.Point(30, 1);
      this.rbLookJoin.Name = "rbLookJoin";
      this.rbLookJoin.Size = new System.Drawing.Size(25, 25);
      this.rbLookJoin.TabIndex = 1;
      this.rbLookJoin.TabStop = true;
      this.toolTip.SetToolTip(this.rbLookJoin, "Двухмерный вид");
      this.rbLookJoin.UseVisualStyleBackColor = true;
      this.rbLookJoin.CheckedChanged += new System.EventHandler(this.rbLook_CheckedChanged);
      // 
      // panelFilling
      // 
      this.panelFilling.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelFilling.Controls.Add(this.rbFillingColor);
      this.panelFilling.Controls.Add(this.rbFillingNone);
      this.panelFilling.Controls.Add(this.rbFillingBackColor);
      this.panelFilling.Location = new System.Drawing.Point(148, 0);
      this.panelFilling.Margin = new System.Windows.Forms.Padding(0);
      this.panelFilling.Name = "panelFilling";
      this.panelFilling.Size = new System.Drawing.Size(88, 29);
      this.panelFilling.TabIndex = 2;
      // 
      // rbFillingColor
      // 
      this.rbFillingColor.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbFillingColor.FlatAppearance.BorderSize = 0;
      this.rbFillingColor.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbFillingColor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbFillingColor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbFillingColor.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbFillingColor.Location = new System.Drawing.Point(30, 1);
      this.rbFillingColor.Name = "rbFillingColor";
      this.rbFillingColor.Size = new System.Drawing.Size(25, 25);
      this.rbFillingColor.TabIndex = 1;
      this.toolTip.SetToolTip(this.rbFillingColor, "Заливка цветом");
      this.rbFillingColor.UseVisualStyleBackColor = true;
      this.rbFillingColor.CheckedChanged += new System.EventHandler(this.rbFilling_CheckedChanged);
      // 
      // rbFillingNone
      // 
      this.rbFillingNone.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbFillingNone.Checked = true;
      this.rbFillingNone.FlatAppearance.BorderSize = 0;
      this.rbFillingNone.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbFillingNone.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbFillingNone.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbFillingNone.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbFillingNone.Location = new System.Drawing.Point(2, 1);
      this.rbFillingNone.Name = "rbFillingNone";
      this.rbFillingNone.Size = new System.Drawing.Size(25, 25);
      this.rbFillingNone.TabIndex = 0;
      this.rbFillingNone.TabStop = true;
      this.toolTip.SetToolTip(this.rbFillingNone, "Не заливать");
      this.rbFillingNone.UseVisualStyleBackColor = true;
      this.rbFillingNone.CheckedChanged += new System.EventHandler(this.rbFilling_CheckedChanged);
      // 
      // rbFillingBackColor
      // 
      this.rbFillingBackColor.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbFillingBackColor.Enabled = false;
      this.rbFillingBackColor.FlatAppearance.BorderSize = 0;
      this.rbFillingBackColor.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbFillingBackColor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbFillingBackColor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbFillingBackColor.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbFillingBackColor.Location = new System.Drawing.Point(58, 1);
      this.rbFillingBackColor.Name = "rbFillingBackColor";
      this.rbFillingBackColor.Size = new System.Drawing.Size(25, 25);
      this.rbFillingBackColor.TabIndex = 2;
      this.toolTip.SetToolTip(this.rbFillingBackColor, "Заливка фоном");
      this.rbFillingBackColor.UseVisualStyleBackColor = true;
      this.rbFillingBackColor.CheckedChanged += new System.EventHandler(this.rbFilling_CheckedChanged);
      // 
      // panelControl
      // 
      this.panelControl.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelControl.Controls.Add(this.btScaleUp);
      this.panelControl.Controls.Add(this.btSeriesDown);
      this.panelControl.Controls.Add(this.btScaleDown);
      this.panelControl.Controls.Add(this.btSeriesUp);
      this.panelControl.Location = new System.Drawing.Point(236, 0);
      this.panelControl.Margin = new System.Windows.Forms.Padding(0);
      this.panelControl.Name = "panelControl";
      this.panelControl.Size = new System.Drawing.Size(116, 29);
      this.panelControl.TabIndex = 3;
      // 
      // btScaleUp
      // 
      this.btScaleUp.FlatAppearance.BorderSize = 0;
      this.btScaleUp.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btScaleUp.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btScaleUp.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btScaleUp.Location = new System.Drawing.Point(2, 1);
      this.btScaleUp.Name = "btScaleUp";
      this.btScaleUp.Size = new System.Drawing.Size(25, 25);
      this.btScaleUp.TabIndex = 0;
      this.toolTip.SetToolTip(this.btScaleUp, "Увеличить");
      this.btScaleUp.UseVisualStyleBackColor = true;
      this.btScaleUp.Click += new System.EventHandler(this.btScaleUp_Click);
      // 
      // btSeriesDown
      // 
      this.btSeriesDown.FlatAppearance.BorderSize = 0;
      this.btSeriesDown.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btSeriesDown.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btSeriesDown.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btSeriesDown.Location = new System.Drawing.Point(86, 1);
      this.btSeriesDown.Name = "btSeriesDown";
      this.btSeriesDown.Size = new System.Drawing.Size(25, 25);
      this.btSeriesDown.TabIndex = 3;
      this.toolTip.SetToolTip(this.btSeriesDown, "Предыдущий график");
      this.btSeriesDown.UseVisualStyleBackColor = true;
      // 
      // btScaleDown
      // 
      this.btScaleDown.FlatAppearance.BorderSize = 0;
      this.btScaleDown.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btScaleDown.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btScaleDown.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btScaleDown.Location = new System.Drawing.Point(30, 1);
      this.btScaleDown.Name = "btScaleDown";
      this.btScaleDown.Size = new System.Drawing.Size(25, 25);
      this.btScaleDown.TabIndex = 1;
      this.toolTip.SetToolTip(this.btScaleDown, "Уменьшить");
      this.btScaleDown.UseVisualStyleBackColor = true;
      this.btScaleDown.Click += new System.EventHandler(this.btScaleDown_Click);
      // 
      // btSeriesUp
      // 
      this.btSeriesUp.FlatAppearance.BorderSize = 0;
      this.btSeriesUp.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btSeriesUp.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btSeriesUp.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btSeriesUp.Location = new System.Drawing.Point(58, 1);
      this.btSeriesUp.Name = "btSeriesUp";
      this.btSeriesUp.Size = new System.Drawing.Size(25, 25);
      this.btSeriesUp.TabIndex = 2;
      this.toolTip.SetToolTip(this.btSeriesUp, "Следующий график");
      this.btSeriesUp.UseVisualStyleBackColor = true;
      // 
      // panelNavigate
      // 
      this.panelNavigate.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelNavigate.Controls.Add(this.chbMainCursor);
      this.panelNavigate.Controls.Add(this.btStepLeft);
      this.panelNavigate.Controls.Add(this.btStepRight);
      this.panelNavigate.Controls.Add(this.btTenStepsLeft);
      this.panelNavigate.Controls.Add(this.btTenStepsRight);
      this.panelNavigate.Controls.Add(this.btEnd);
      this.panelNavigate.Controls.Add(this.btHome);
      this.panelNavigate.Location = new System.Drawing.Point(352, 0);
      this.panelNavigate.Margin = new System.Windows.Forms.Padding(0);
      this.panelNavigate.Name = "panelNavigate";
      this.panelNavigate.Size = new System.Drawing.Size(200, 29);
      this.panelNavigate.TabIndex = 4;
      // 
      // btStepLeft
      // 
      this.btStepLeft.FlatAppearance.BorderSize = 0;
      this.btStepLeft.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btStepLeft.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btStepLeft.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btStepLeft.Location = new System.Drawing.Point(30, 1);
      this.btStepLeft.Name = "btStepLeft";
      this.btStepLeft.Size = new System.Drawing.Size(25, 25);
      this.btStepLeft.TabIndex = 1;
      this.toolTip.SetToolTip(this.btStepLeft, "Влево на шаг");
      this.btStepLeft.UseVisualStyleBackColor = true;
      this.btStepLeft.MouseDown += new System.Windows.Forms.MouseEventHandler(this.btSteps_MouseDown);
      // 
      // btStepRight
      // 
      this.btStepRight.FlatAppearance.BorderSize = 0;
      this.btStepRight.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btStepRight.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btStepRight.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btStepRight.Location = new System.Drawing.Point(58, 1);
      this.btStepRight.Name = "btStepRight";
      this.btStepRight.Size = new System.Drawing.Size(25, 25);
      this.btStepRight.TabIndex = 2;
      this.toolTip.SetToolTip(this.btStepRight, "Вправо на шаг");
      this.btStepRight.UseVisualStyleBackColor = true;
      this.btStepRight.MouseDown += new System.Windows.Forms.MouseEventHandler(this.btSteps_MouseDown);
      // 
      // btTenStepsLeft
      // 
      this.btTenStepsLeft.FlatAppearance.BorderSize = 0;
      this.btTenStepsLeft.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btTenStepsLeft.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btTenStepsLeft.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btTenStepsLeft.Location = new System.Drawing.Point(86, 1);
      this.btTenStepsLeft.Name = "btTenStepsLeft";
      this.btTenStepsLeft.Size = new System.Drawing.Size(25, 25);
      this.btTenStepsLeft.TabIndex = 3;
      this.toolTip.SetToolTip(this.btTenStepsLeft, "Влево на несколько шагов");
      this.btTenStepsLeft.UseVisualStyleBackColor = true;
      this.btTenStepsLeft.MouseDown += new System.Windows.Forms.MouseEventHandler(this.btSteps_MouseDown);
      // 
      // btTenStepsRight
      // 
      this.btTenStepsRight.FlatAppearance.BorderSize = 0;
      this.btTenStepsRight.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btTenStepsRight.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btTenStepsRight.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btTenStepsRight.Location = new System.Drawing.Point(114, 1);
      this.btTenStepsRight.Name = "btTenStepsRight";
      this.btTenStepsRight.Size = new System.Drawing.Size(25, 25);
      this.btTenStepsRight.TabIndex = 4;
      this.toolTip.SetToolTip(this.btTenStepsRight, "Вправо на несколько шагов");
      this.btTenStepsRight.UseVisualStyleBackColor = true;
      this.btTenStepsRight.MouseDown += new System.Windows.Forms.MouseEventHandler(this.btSteps_MouseDown);
      // 
      // btEnd
      // 
      this.btEnd.FlatAppearance.BorderSize = 0;
      this.btEnd.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btEnd.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btEnd.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btEnd.Location = new System.Drawing.Point(170, 1);
      this.btEnd.Name = "btEnd";
      this.btEnd.Size = new System.Drawing.Size(25, 25);
      this.btEnd.TabIndex = 6;
      this.toolTip.SetToolTip(this.btEnd, "В конец");
      this.btEnd.UseVisualStyleBackColor = true;
      // 
      // btHome
      // 
      this.btHome.FlatAppearance.BorderSize = 0;
      this.btHome.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btHome.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btHome.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btHome.Location = new System.Drawing.Point(142, 1);
      this.btHome.Name = "btHome";
      this.btHome.Size = new System.Drawing.Size(25, 25);
      this.btHome.TabIndex = 5;
      this.toolTip.SetToolTip(this.btHome, "В начало");
      this.btHome.UseVisualStyleBackColor = true;
      // 
      // panelMarkers
      // 
      this.panelMarkers.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelMarkers.Controls.Add(this.chbMarkers);
      this.panelMarkers.Controls.Add(this.rbMarkerNone);
      this.panelMarkers.Controls.Add(this.rbMarkerBand1);
      this.panelMarkers.Controls.Add(this.rbMarkerRow);
      this.panelMarkers.Controls.Add(this.rbMarkerBand2);
      this.panelMarkers.Location = new System.Drawing.Point(552, 0);
      this.panelMarkers.Margin = new System.Windows.Forms.Padding(0);
      this.panelMarkers.Name = "panelMarkers";
      this.panelMarkers.Size = new System.Drawing.Size(144, 29);
      this.panelMarkers.TabIndex = 5;
      // 
      // chbMarkers
      // 
      this.chbMarkers.Appearance = System.Windows.Forms.Appearance.Button;
      this.chbMarkers.BackColor = System.Drawing.Color.White;
      this.chbMarkers.BackgroundImageLayout = System.Windows.Forms.ImageLayout.Center;
      this.chbMarkers.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.Highlight;
      this.chbMarkers.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.Highlight;
      this.chbMarkers.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.chbMarkers.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.chbMarkers.Location = new System.Drawing.Point(2, 1);
      this.chbMarkers.Name = "chbMarkers";
      this.chbMarkers.Size = new System.Drawing.Size(25, 25);
      this.chbMarkers.TabIndex = 4;
      this.toolTip.SetToolTip(this.chbMarkers, "Координаты маркеров");
      this.chbMarkers.UseVisualStyleBackColor = false;
      this.chbMarkers.CheckedChanged += new System.EventHandler(this.chbMarkers_CheckedChanged);
      // 
      // rbMarkerNone
      // 
      this.rbMarkerNone.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbMarkerNone.Checked = true;
      this.rbMarkerNone.FlatAppearance.BorderSize = 0;
      this.rbMarkerNone.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerNone.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerNone.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbMarkerNone.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbMarkerNone.Location = new System.Drawing.Point(30, 1);
      this.rbMarkerNone.Name = "rbMarkerNone";
      this.rbMarkerNone.Size = new System.Drawing.Size(25, 25);
      this.rbMarkerNone.TabIndex = 0;
      this.rbMarkerNone.TabStop = true;
      this.toolTip.SetToolTip(this.rbMarkerNone, "Без маркеров");
      this.rbMarkerNone.UseVisualStyleBackColor = true;
      this.rbMarkerNone.CheckedChanged += new System.EventHandler(this.rbMarkers_CheckedChanged);
      // 
      // rbMarkerBand1
      // 
      this.rbMarkerBand1.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbMarkerBand1.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand1.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand1.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand1.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbMarkerBand1.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbMarkerBand1.Location = new System.Drawing.Point(86, 1);
      this.rbMarkerBand1.Name = "rbMarkerBand1";
      this.rbMarkerBand1.Size = new System.Drawing.Size(25, 25);
      this.rbMarkerBand1.TabIndex = 2;
      this.toolTip.SetToolTip(this.rbMarkerBand1, "Полоса 1");
      this.rbMarkerBand1.UseVisualStyleBackColor = true;
      this.rbMarkerBand1.CheckedChanged += new System.EventHandler(this.rbMarkers_CheckedChanged);
      // 
      // rbMarkerRow
      // 
      this.rbMarkerRow.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbMarkerRow.FlatAppearance.BorderSize = 0;
      this.rbMarkerRow.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerRow.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerRow.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbMarkerRow.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbMarkerRow.Location = new System.Drawing.Point(58, 1);
      this.rbMarkerRow.Name = "rbMarkerRow";
      this.rbMarkerRow.Size = new System.Drawing.Size(25, 25);
      this.rbMarkerRow.TabIndex = 1;
      this.toolTip.SetToolTip(this.rbMarkerRow, "Ряды");
      this.rbMarkerRow.UseVisualStyleBackColor = true;
      this.rbMarkerRow.CheckedChanged += new System.EventHandler(this.rbMarkers_CheckedChanged);
      // 
      // rbMarkerBand2
      // 
      this.rbMarkerBand2.Appearance = System.Windows.Forms.Appearance.Button;
      this.rbMarkerBand2.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand2.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand2.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand2.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.rbMarkerBand2.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.rbMarkerBand2.Location = new System.Drawing.Point(114, 1);
      this.rbMarkerBand2.Name = "rbMarkerBand2";
      this.rbMarkerBand2.Size = new System.Drawing.Size(25, 25);
      this.rbMarkerBand2.TabIndex = 3;
      this.toolTip.SetToolTip(this.rbMarkerBand2, "Полоса 2");
      this.rbMarkerBand2.UseVisualStyleBackColor = true;
      this.rbMarkerBand2.CheckedChanged += new System.EventHandler(this.rbMarkers_CheckedChanged);
      // 
      // panelTitle
      // 
      this.panelTitle.BackColor = System.Drawing.SystemColors.InactiveCaption;
      this.panelTitle.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelTitle.Controls.Add(this.panelSeriesColor);
      this.panelTitle.Controls.Add(this.panelMouse);
      this.panelTitle.Controls.Add(this.panelKeyboard);
      this.panelTitle.Controls.Add(this.chbSettings);
      this.panelTitle.Controls.Add(this.panelFixed);
      this.panelTitle.Controls.Add(this.panelButtons);
      this.panelTitle.Controls.Add(this.labelTitle);
      this.panelTitle.Controls.Add(this.pbIcon);
      this.panelTitle.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelTitle.Location = new System.Drawing.Point(0, 0);
      this.panelTitle.Name = "panelTitle";
      this.panelTitle.Size = new System.Drawing.Size(704, 29);
      this.panelTitle.TabIndex = 1;
      // 
      // panelSeriesColor
      // 
      this.panelSeriesColor.Controls.Add(this.chbSeriesColor);
      this.panelSeriesColor.Dock = System.Windows.Forms.DockStyle.Right;
      this.panelSeriesColor.Location = new System.Drawing.Point(231, 0);
      this.panelSeriesColor.Name = "panelSeriesColor";
      this.panelSeriesColor.Size = new System.Drawing.Size(26, 27);
      this.panelSeriesColor.TabIndex = 2;
      // 
      // chbSeriesColor
      // 
      this.chbSeriesColor.Appearance = System.Windows.Forms.Appearance.Button;
      this.chbSeriesColor.BackColor = System.Drawing.SystemColors.Control;
      this.chbSeriesColor.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.chbSeriesColor.Location = new System.Drawing.Point(3, 3);
      this.chbSeriesColor.Name = "chbSeriesColor";
      this.chbSeriesColor.Size = new System.Drawing.Size(20, 20);
      this.chbSeriesColor.TabIndex = 0;
      this.toolTip.SetToolTip(this.chbSeriesColor, "Список акустик");
      this.chbSeriesColor.UseVisualStyleBackColor = false;
      this.chbSeriesColor.CheckedChanged += new System.EventHandler(this.chbSeriesColor_CheckedChanged);
      this.chbSeriesColor.BackColorChanged += new System.EventHandler(this.chbSeriesColor_BackColorChanged);
      // 
      // panelMouse
      // 
      this.panelMouse.Controls.Add(this.tbMouseX);
      this.panelMouse.Controls.Add(this.tbMouseY);
      this.panelMouse.Controls.Add(this.pbMouse);
      this.panelMouse.Dock = System.Windows.Forms.DockStyle.Right;
      this.panelMouse.Location = new System.Drawing.Point(257, 0);
      this.panelMouse.Name = "panelMouse";
      this.panelMouse.Size = new System.Drawing.Size(130, 27);
      this.panelMouse.TabIndex = 3;
      // 
      // tbMouseX
      // 
      this.tbMouseX.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbMouseX.Location = new System.Drawing.Point(19, 3);
      this.tbMouseX.Name = "tbMouseX";
      this.tbMouseX.ReadOnly = true;
      this.tbMouseX.Size = new System.Drawing.Size(55, 20);
      this.tbMouseX.TabIndex = 0;
      // 
      // tbMouseY
      // 
      this.tbMouseY.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbMouseY.Location = new System.Drawing.Point(74, 3);
      this.tbMouseY.Name = "tbMouseY";
      this.tbMouseY.ReadOnly = true;
      this.tbMouseY.Size = new System.Drawing.Size(55, 20);
      this.tbMouseY.TabIndex = 1;
      // 
      // chbSettings
      // 
      this.chbSettings.Appearance = System.Windows.Forms.Appearance.Button;
      this.chbSettings.BackColor = System.Drawing.SystemColors.Control;
      this.chbSettings.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.chbSettings.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.chbSettings.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.chbSettings.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.chbSettings.Location = new System.Drawing.Point(3, 1);
      this.chbSettings.Name = "chbSettings";
      this.chbSettings.Size = new System.Drawing.Size(25, 25);
      this.chbSettings.TabIndex = 0;
      this.toolTip.SetToolTip(this.chbSettings, "Панель инструментов");
      this.chbSettings.UseVisualStyleBackColor = false;
      this.chbSettings.CheckedChanged += new System.EventHandler(this.chbSettings_CheckedChanged);
      // 
      // panelFixed
      // 
      this.panelFixed.Controls.Add(this.pbFixed);
      this.panelFixed.Controls.Add(this.tbFixedX);
      this.panelFixed.Controls.Add(this.tbFixedY);
      this.panelFixed.Dock = System.Windows.Forms.DockStyle.Right;
      this.panelFixed.Location = new System.Drawing.Point(517, 0);
      this.panelFixed.Name = "panelFixed";
      this.panelFixed.Size = new System.Drawing.Size(130, 27);
      this.panelFixed.TabIndex = 5;
      // 
      // tbFixedX
      // 
      this.tbFixedX.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbFixedX.Location = new System.Drawing.Point(19, 3);
      this.tbFixedX.Name = "tbFixedX";
      this.tbFixedX.Size = new System.Drawing.Size(55, 20);
      this.tbFixedX.TabIndex = 0;
      this.tbFixedX.KeyDown += new System.Windows.Forms.KeyEventHandler(this.textBox_KeyDown);
      // 
      // tbFixedY
      // 
      this.tbFixedY.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbFixedY.Location = new System.Drawing.Point(74, 3);
      this.tbFixedY.Name = "tbFixedY";
      this.tbFixedY.ReadOnly = true;
      this.tbFixedY.Size = new System.Drawing.Size(55, 20);
      this.tbFixedY.TabIndex = 1;
      // 
      // panelButtons
      // 
      this.panelButtons.Controls.Add(this.btMinimize);
      this.panelButtons.Controls.Add(this.btClose);
      this.panelButtons.Dock = System.Windows.Forms.DockStyle.Right;
      this.panelButtons.Location = new System.Drawing.Point(647, 0);
      this.panelButtons.Name = "panelButtons";
      this.panelButtons.Size = new System.Drawing.Size(55, 27);
      this.panelButtons.TabIndex = 6;
      // 
      // btMinimize
      // 
      this.btMinimize.BackColor = System.Drawing.SystemColors.Control;
      this.btMinimize.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btMinimize.Location = new System.Drawing.Point(2, 1);
      this.btMinimize.Name = "btMinimize";
      this.btMinimize.Size = new System.Drawing.Size(25, 25);
      this.btMinimize.TabIndex = 0;
      this.toolTip.SetToolTip(this.btMinimize, "Свернуть");
      this.btMinimize.UseVisualStyleBackColor = false;
      // 
      // btClose
      // 
      this.btClose.BackColor = System.Drawing.SystemColors.Control;
      this.btClose.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btClose.Location = new System.Drawing.Point(28, 1);
      this.btClose.Name = "btClose";
      this.btClose.Size = new System.Drawing.Size(25, 25);
      this.btClose.TabIndex = 1;
      this.toolTip.SetToolTip(this.btClose, "Закрыть");
      this.btClose.UseVisualStyleBackColor = false;
      // 
      // pbMouseCol
      // 
      this.pbMouseCol.Image = ((System.Drawing.Image)(resources.GetObject("pbMouseCol.Image")));
      this.pbMouseCol.Location = new System.Drawing.Point(258, 3);
      this.pbMouseCol.Name = "pbMouseCol";
      this.pbMouseCol.Size = new System.Drawing.Size(15, 15);
      this.pbMouseCol.TabIndex = 8;
      this.pbMouseCol.TabStop = false;
      // 
      // pbKeyboardCol
      // 
      this.pbKeyboardCol.Image = ((System.Drawing.Image)(resources.GetObject("pbKeyboardCol.Image")));
      this.pbKeyboardCol.Location = new System.Drawing.Point(328, 3);
      this.pbKeyboardCol.Name = "pbKeyboardCol";
      this.pbKeyboardCol.Size = new System.Drawing.Size(15, 15);
      this.pbKeyboardCol.TabIndex = 7;
      this.pbKeyboardCol.TabStop = false;
      // 
      // pbFixedCol
      // 
      this.pbFixedCol.Image = ((System.Drawing.Image)(resources.GetObject("pbFixedCol.Image")));
      this.pbFixedCol.ImageLocation = "";
      this.pbFixedCol.Location = new System.Drawing.Point(398, 3);
      this.pbFixedCol.Name = "pbFixedCol";
      this.pbFixedCol.Size = new System.Drawing.Size(15, 15);
      this.pbFixedCol.TabIndex = 6;
      this.pbFixedCol.TabStop = false;
      // 
      // chart
      // 
      // 
      // 
      // 
      this.chart.Aspect.Chart3DPercent = 0;
      this.chart.Aspect.Elevation = 360;
      this.chart.Aspect.ElevationFloat = 360D;
      this.chart.Aspect.Perspective = 0;
      this.chart.Aspect.Rotation = 360;
      this.chart.Aspect.RotationFloat = 360D;
      this.chart.Aspect.ZOffset = 0D;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Bottom.MaximumOffset = 5;
      this.chart.Axes.Bottom.MinimumOffset = 5;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Left.Labels.ValueFormat = "#,##0.#####";
      this.chart.Axes.Left.MaximumOffset = 5;
      this.chart.Axes.Left.MinimumOffset = 5;
      // 
      // 
      // 
      this.chart.Axes.Right.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Top.Visible = false;
      this.chart.BackColor = System.Drawing.Color.Transparent;
      this.chart.Cursor = System.Windows.Forms.Cursors.Default;
      this.chart.Dock = System.Windows.Forms.DockStyle.Fill;
      // 
      // 
      // 
      this.chart.Header.AdjustFrame = false;
      // 
      // 
      // 
      this.chart.Header.Brush.Visible = false;
      this.chart.Header.Lines = new string[] {
        ""};
      // 
      // 
      // 
      this.chart.Header.Pen.Visible = false;
      this.chart.Header.Transparent = false;
      this.chart.Header.Visible = false;
      // 
      // 
      // 
      this.chart.Legend.LegendStyle = Steema.TeeChart.LegendStyles.Series;
      // 
      // 
      // 
      this.chart.Legend.Shadow.Visible = false;
      // 
      // 
      // 
      this.chart.Legend.Symbol.Visible = false;
      this.chart.Legend.Visible = false;
      this.chart.Location = new System.Drawing.Point(0, 58);
      this.chart.Name = "chart";
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Bevel.Outer = Steema.TeeChart.Drawing.BevelStyles.None;
      // 
      // 
      // 
      this.chart.Panel.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))));
      this.chart.Panel.Brush.Solid = false;
      this.chart.Panel.MarginBottom = 10D;
      this.chart.Panel.MarginLeft = 10D;
      this.chart.Panel.MarginRight = 10D;
      this.chart.Panel.MarginTop = 10D;
      this.chart.Panel.MarginUnits = Steema.TeeChart.PanelMarginUnits.Pixels;
      // 
      // 
      // 
      this.chart.Panel.Pen.Visible = true;
      this.chart.Panel.Pen.Width = 0;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Shadow.Brush.Visible = false;
      this.chart.Size = new System.Drawing.Size(704, 144);
      this.chart.TabIndex = 0;
      this.chart.Tools.Add(this.cursorMouse);
      this.chart.Tools.Add(this.cursorKeyboard);
      this.chart.Tools.Add(this.cursorFixed);
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Back.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chart.Walls.Back.Pen.Visible = false;
      // 
      // 
      // 
      this.chart.Walls.Bottom.Visible = false;
      // 
      // 
      // 
      this.chart.Walls.Left.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Zoom.Brush.Visible = false;
      // 
      // 
      // 
      this.chart.Zoom.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      this.chart.BeforeDrawSeries += new Steema.TeeChart.PaintChartEventHandler(this.chart_BeforeDrawSeries);
      this.chart.KeyDown += new System.Windows.Forms.KeyEventHandler(this.chart_KeyDown);
      this.chart.MouseClick += new System.Windows.Forms.MouseEventHandler(this.chart_MouseClick);
      // 
      // cursorMouse
      // 
      this.cursorMouse.CursorClickTolerance = -1;
      this.cursorMouse.FollowMouse = true;
      this.cursorMouse.HorizSize = 4;
      // 
      // 
      // 
      this.cursorMouse.Pen.Color = System.Drawing.Color.Red;
      this.cursorMouse.ScopeSize = 5;
      this.cursorMouse.ScopeStyle = Steema.TeeChart.Tools.ScopeCursorStyle.Circle;
      this.cursorMouse.Snap = true;
      this.cursorMouse.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Vertical;
      this.cursorMouse.Style = Steema.TeeChart.Tools.CursorToolStyles.Scope;
      this.cursorMouse.UseChartRect = true;
      this.cursorMouse.UseSeriesZ = true;
      // 
      // cursorKeyboard
      // 
      this.cursorKeyboard.CursorClickTolerance = -1;
      this.cursorKeyboard.HorizSize = 4;
      this.cursorKeyboard.ScopeSize = 5;
      this.cursorKeyboard.ScopeStyle = Steema.TeeChart.Tools.ScopeCursorStyle.Circle;
      this.cursorKeyboard.Snap = true;
      this.cursorKeyboard.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Vertical;
      this.cursorKeyboard.Style = Steema.TeeChart.Tools.CursorToolStyles.Scope;
      this.cursorKeyboard.UseChartRect = true;
      this.cursorKeyboard.UseSeriesZ = true;
      // 
      // cursorFixed
      // 
      this.cursorFixed.CursorClickTolerance = -1;
      this.cursorFixed.HorizSize = 4;
      // 
      // 
      // 
      this.cursorFixed.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      this.cursorFixed.ScopeSize = 5;
      this.cursorFixed.Snap = true;
      this.cursorFixed.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Vertical;
      this.cursorFixed.Style = Steema.TeeChart.Tools.CursorToolStyles.Scope;
      this.cursorFixed.UseChartRect = true;
      this.cursorFixed.UseSeriesZ = true;
      // 
      // chbMainCursor
      // 
      this.chbMainCursor.Appearance = System.Windows.Forms.Appearance.Button;
      this.chbMainCursor.BackColor = System.Drawing.Color.White;
      this.chbMainCursor.BackgroundImage = ((System.Drawing.Image)(resources.GetObject("chbMainCursor.BackgroundImage")));
      this.chbMainCursor.BackgroundImageLayout = System.Windows.Forms.ImageLayout.Center;
      this.chbMainCursor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.Highlight;
      this.chbMainCursor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.chbMainCursor.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.chbMainCursor.Location = new System.Drawing.Point(2, 1);
      this.chbMainCursor.Name = "chbMainCursor";
      this.chbMainCursor.Size = new System.Drawing.Size(25, 25);
      this.chbMainCursor.TabIndex = 0;
      this.toolTip.SetToolTip(this.chbMainCursor, "Управляемый курсор");
      this.chbMainCursor.UseVisualStyleBackColor = false;
      this.chbMainCursor.CheckedChanged += new System.EventHandler(this.chbMainCursor_CheckedChanged);
      // 
      // pbMouse
      // 
      this.pbMouse.BackColor = System.Drawing.Color.White;
      this.pbMouse.BackgroundImage = ((System.Drawing.Image)(resources.GetObject("pbMouse.BackgroundImage")));
      this.pbMouse.BackgroundImageLayout = System.Windows.Forms.ImageLayout.Center;
      this.pbMouse.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.pbMouse.ImageLocation = "";
      this.pbMouse.Location = new System.Drawing.Point(2, 3);
      this.pbMouse.Name = "pbMouse";
      this.pbMouse.Size = new System.Drawing.Size(17, 20);
      this.pbMouse.TabIndex = 5;
      this.pbMouse.TabStop = false;
      // 
      // pbKeyboard
      // 
      this.pbKeyboard.BackColor = System.Drawing.Color.White;
      this.pbKeyboard.BackgroundImage = ((System.Drawing.Image)(resources.GetObject("pbKeyboard.BackgroundImage")));
      this.pbKeyboard.BackgroundImageLayout = System.Windows.Forms.ImageLayout.Center;
      this.pbKeyboard.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.pbKeyboard.Location = new System.Drawing.Point(2, 3);
      this.pbKeyboard.Name = "pbKeyboard";
      this.pbKeyboard.Size = new System.Drawing.Size(17, 20);
      this.pbKeyboard.TabIndex = 5;
      this.pbKeyboard.TabStop = false;
      this.toolTip.SetToolTip(this.pbKeyboard, "Основной курсор (Ctrl)");
      // 
      // pbFixed
      // 
      this.pbFixed.BackColor = System.Drawing.Color.White;
      this.pbFixed.BackgroundImage = ((System.Drawing.Image)(resources.GetObject("pbFixed.BackgroundImage")));
      this.pbFixed.BackgroundImageLayout = System.Windows.Forms.ImageLayout.Center;
      this.pbFixed.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.pbFixed.ImageLocation = "";
      this.pbFixed.Location = new System.Drawing.Point(2, 3);
      this.pbFixed.Name = "pbFixed";
      this.pbFixed.Size = new System.Drawing.Size(17, 20);
      this.pbFixed.TabIndex = 5;
      this.pbFixed.TabStop = false;
      this.toolTip.SetToolTip(this.pbFixed, "Дополнительный курсор (Alt)");
      // 
      // pbIcon
      // 
      this.pbIcon.Location = new System.Drawing.Point(33, 5);
      this.pbIcon.Name = "pbIcon";
      this.pbIcon.Size = new System.Drawing.Size(16, 16);
      this.pbIcon.TabIndex = 10;
      this.pbIcon.TabStop = false;
      // 
      // VisualizerForm
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.ClientSize = new System.Drawing.Size(704, 202);
      this.Controls.Add(this.panelMain);
      this.DoubleBuffered = true;
      this.KeyPreview = true;
      this.Name = "VisualizerForm";
      this.Text = "Заголовок";
      this.FormClosing += new System.Windows.Forms.FormClosingEventHandler(this.VisForm_FormClosing);
      this.panelKeyboard.ResumeLayout(false);
      this.panelKeyboard.PerformLayout();
      this.panelMain.ResumeLayout(false);
      this.panelMain.PerformLayout();
      this.panelMarkerPoints.ResumeLayout(false);
      this.panelMarkerHeader.ResumeLayout(false);
      this.panelMarkerHeader.PerformLayout();
      this.panelAcsSeriesList.ResumeLayout(false);
      this.panelListHeader.ResumeLayout(false);
      this.panelListHeader.PerformLayout();
      this.panelUpDown.ResumeLayout(false);
      this.panelTools.ResumeLayout(false);
      this.panelImage.ResumeLayout(false);
      this.panelLook.ResumeLayout(false);
      this.panelFilling.ResumeLayout(false);
      this.panelControl.ResumeLayout(false);
      this.panelNavigate.ResumeLayout(false);
      this.panelMarkers.ResumeLayout(false);
      this.panelTitle.ResumeLayout(false);
      this.panelTitle.PerformLayout();
      this.panelSeriesColor.ResumeLayout(false);
      this.panelMouse.ResumeLayout(false);
      this.panelMouse.PerformLayout();
      this.panelFixed.ResumeLayout(false);
      this.panelFixed.PerformLayout();
      this.panelButtons.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.pbMouseCol)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbKeyboardCol)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbFixedCol)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbMouse)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbKeyboard)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbFixed)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.pbIcon)).EndInit();
      this.ResumeLayout(false);

    }

    #endregion

    protected System.Windows.Forms.Label labelTitle;
    private System.Windows.Forms.Panel panelKeyboard;
    private System.Windows.Forms.PictureBox pbKeyboard;
    private System.Windows.Forms.PictureBox pbMouse;
    protected Steema.TeeChart.TChart chart;
    protected Steema.TeeChart.Tools.CursorTool cursorMouse;
    protected System.Windows.Forms.Panel panelMain;
    private System.Windows.Forms.Panel panelFixed;
    private System.Windows.Forms.PictureBox pbFixed;
    private System.Windows.Forms.Panel panelMouse;
    private System.Windows.Forms.Panel panelButtons;
    private System.Windows.Forms.Button btMinimize;
    private System.Windows.Forms.Button btClose;
    protected System.Windows.Forms.CheckBox chbSettings;
    protected System.Windows.Forms.TextBox tbKeyboardX;
    protected System.Windows.Forms.TextBox tbKeyboardY;
    protected System.Windows.Forms.TextBox tbFixedX;
    protected System.Windows.Forms.TextBox tbFixedY;
    protected System.Windows.Forms.TextBox tbMouseX;
    protected System.Windows.Forms.TextBox tbMouseY;
    private System.Windows.Forms.Panel panelTitle;
    protected Steema.TeeChart.Tools.CursorTool cursorKeyboard;
    protected Steema.TeeChart.Tools.CursorTool cursorFixed;
    private System.Windows.Forms.Button btCopyImage;
    private System.Windows.Forms.Button btSaveImage;
    private System.Windows.Forms.RadioButton rbFillingNone;
    private System.Windows.Forms.RadioButton rbLookRaised;
    private System.Windows.Forms.RadioButton rbLookJoin;
    private System.Windows.Forms.RadioButton rbFillingBackColor;
    private System.Windows.Forms.Panel panelSeriesColor;
    private System.Windows.Forms.ColumnHeader colSeries;
    private System.Windows.Forms.ColumnHeader colMousePoint;
    private System.Windows.Forms.Panel panelUpDown;
    protected System.Windows.Forms.Panel panelAcsSeriesList;
    protected System.Windows.Forms.ListView lvSeries;
    protected System.Windows.Forms.Button btDown;
    protected System.Windows.Forms.Button btUp;
    protected System.Windows.Forms.ImageList imgColors;
    private System.Windows.Forms.ColumnHeader colFixedPoint;
    private System.Windows.Forms.ColumnHeader colKeyboardPoint;
    private System.Windows.Forms.Panel panelListHeader;
    private System.Windows.Forms.Label labelAcsSeries;
    private System.Windows.Forms.PictureBox pbMouseCol;
    private System.Windows.Forms.PictureBox pbKeyboardCol;
    private System.Windows.Forms.PictureBox pbFixedCol;
    private System.Windows.Forms.Button btScaleDown;
    private System.Windows.Forms.Button btScaleUp;
    private System.Windows.Forms.Button btEnd;
    private System.Windows.Forms.Button btHome;
    private System.Windows.Forms.Button btTenStepsRight;
    private System.Windows.Forms.Button btTenStepsLeft;
    private System.Windows.Forms.Button btStepRight;
    private System.Windows.Forms.Button btStepLeft;
    private System.Windows.Forms.Button btSeriesDown;
    private System.Windows.Forms.Button btSeriesUp;
    protected System.Windows.Forms.Timer timerButtons;
    private System.Windows.Forms.Panel panelImage;
    private System.Windows.Forms.CheckBox chbMainCursor;
    private System.Windows.Forms.RadioButton rbMarkerNone;
    private System.Windows.Forms.PictureBox pbIcon;
    private System.Windows.Forms.CheckBox chbSeriesColor;
    protected System.Windows.Forms.RadioButton rbFillingColor;
    protected System.Windows.Forms.RadioButton rbLookCascade;
    protected System.Windows.Forms.RadioButton rbMarkerBand1;
    protected System.Windows.Forms.RadioButton rbMarkerRow;
    protected System.Windows.Forms.RadioButton rbMarkerBand2;
    protected System.Windows.Forms.FlowLayoutPanel panelTools;
    protected System.Windows.Forms.Panel panelLook;
    protected System.Windows.Forms.Panel panelFilling;
    protected System.Windows.Forms.Panel panelNavigate;
    protected System.Windows.Forms.Panel panelControl;
    protected System.Windows.Forms.Panel panelMarkers;
    protected System.Windows.Forms.ToolTip toolTip;
    private System.Windows.Forms.ColumnHeader colMarkerX;
    private System.Windows.Forms.ColumnHeader colMarkerY;
    private System.Windows.Forms.Panel panelMarkerHeader;
    private System.Windows.Forms.Label labelMarkers;
    private System.Windows.Forms.CheckBox chbMarkers;
    protected System.Windows.Forms.Panel panelMarkerPoints;
    protected System.Windows.Forms.ListView lvMarkers;
  }
}