namespace DSP.Processors.Rounded
{
  partial class RoundedSpectrDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.GroupBox gbSettings;
      System.Windows.Forms.Label labelFilterFreq;
      System.Windows.Forms.Label labelUpperFreq;
      System.Windows.Forms.Label labelNumAverages;
      System.Windows.Forms.Label labelLength;
      System.Windows.Forms.GroupBox gbAllows;
      this.numBandPassFreq = new System.Windows.Forms.NumericUpDown();
      this.numNumAverages = new System.Windows.Forms.NumericUpDown();
      this.numLength = new System.Windows.Forms.NumericUpDown();
      this.numFreq = new System.Windows.Forms.NumericUpDown();
      this.cbBandPassFreq = new System.Windows.Forms.ComboBox();
      this.cbFreq = new System.Windows.Forms.ComboBox();
      this.cbLength = new System.Windows.Forms.ComboBox();
      this.cbNumAverages = new System.Windows.Forms.ComboBox();
      this.labelBandFilterOrder = new System.Windows.Forms.Label();
      this.numBandFilterOrder = new System.Windows.Forms.NumericUpDown();
      this.chbCenter = new System.Windows.Forms.CheckBox();
      this.labelFilterOrder = new System.Windows.Forms.Label();
      this.chbDecimate = new System.Windows.Forms.CheckBox();
      this.chbHannWindow = new System.Windows.Forms.CheckBox();
      this.chbLowFilter = new System.Windows.Forms.CheckBox();
      this.numOrder = new System.Windows.Forms.NumericUpDown();
      this.chbZeroFill = new System.Windows.Forms.CheckBox();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      gbSettings = new System.Windows.Forms.GroupBox();
      labelFilterFreq = new System.Windows.Forms.Label();
      labelUpperFreq = new System.Windows.Forms.Label();
      labelNumAverages = new System.Windows.Forms.Label();
      labelLength = new System.Windows.Forms.Label();
      gbAllows = new System.Windows.Forms.GroupBox();
      gbSettings.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numBandPassFreq)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numNumAverages)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).BeginInit();
      gbAllows.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numBandFilterOrder)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).BeginInit();
      this.SuspendLayout();
      // 
      // gbSettings
      // 
      gbSettings.Controls.Add(this.numBandPassFreq);
      gbSettings.Controls.Add(this.numNumAverages);
      gbSettings.Controls.Add(this.numLength);
      gbSettings.Controls.Add(this.numFreq);
      gbSettings.Controls.Add(labelFilterFreq);
      gbSettings.Controls.Add(this.cbBandPassFreq);
      gbSettings.Controls.Add(labelUpperFreq);
      gbSettings.Controls.Add(labelNumAverages);
      gbSettings.Controls.Add(labelLength);
      gbSettings.Controls.Add(this.cbFreq);
      gbSettings.Controls.Add(this.cbLength);
      gbSettings.Controls.Add(this.cbNumAverages);
      gbSettings.Location = new System.Drawing.Point(6, 184);
      gbSettings.Name = "gbSettings";
      gbSettings.Size = new System.Drawing.Size(250, 121);
      gbSettings.TabIndex = 1;
      gbSettings.TabStop = false;
      gbSettings.Text = "Настройки спектра";
      // 
      // numBandPassFreq
      // 
      this.numBandPassFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numBandPassFreq.Location = new System.Drawing.Point(140, 95);
      this.numBandPassFreq.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numBandPassFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numBandPassFreq.Name = "numBandPassFreq";
      this.numBandPassFreq.Size = new System.Drawing.Size(66, 20);
      this.numBandPassFreq.TabIndex = 10;
      this.numBandPassFreq.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numNumAverages
      // 
      this.numNumAverages.Location = new System.Drawing.Point(140, 70);
      this.numNumAverages.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numNumAverages.Name = "numNumAverages";
      this.numNumAverages.Size = new System.Drawing.Size(66, 20);
      this.numNumAverages.TabIndex = 7;
      this.numNumAverages.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numLength
      // 
      this.numLength.Increment = new decimal(new int[] {
            100,
            0,
            0,
            0});
      this.numLength.Location = new System.Drawing.Point(140, 45);
      this.numLength.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numLength.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numLength.Name = "numLength";
      this.numLength.Size = new System.Drawing.Size(66, 20);
      this.numLength.TabIndex = 4;
      this.numLength.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numFreq
      // 
      this.numFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numFreq.Location = new System.Drawing.Point(140, 19);
      this.numFreq.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numFreq.Name = "numFreq";
      this.numFreq.Size = new System.Drawing.Size(66, 20);
      this.numFreq.TabIndex = 1;
      this.numFreq.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // labelFilterFreq
      // 
      labelFilterFreq.AutoSize = true;
      labelFilterFreq.Location = new System.Drawing.Point(45, 97);
      labelFilterFreq.Name = "labelFilterFreq";
      labelFilterFreq.Size = new System.Drawing.Size(65, 13);
      labelFilterFreq.TabIndex = 9;
      labelFilterFreq.Text = "Фильтр, Гц";
      // 
      // cbBandPassFreq
      // 
      this.cbBandPassFreq.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbBandPassFreq.DropDownWidth = 70;
      this.cbBandPassFreq.FormatString = "N0";
      this.cbBandPassFreq.FormattingEnabled = true;
      this.cbBandPassFreq.Location = new System.Drawing.Point(207, 94);
      this.cbBandPassFreq.Name = "cbBandPassFreq";
      this.cbBandPassFreq.Size = new System.Drawing.Size(17, 21);
      this.cbBandPassFreq.TabIndex = 11;
      // 
      // labelUpperFreq
      // 
      labelUpperFreq.AutoSize = true;
      labelUpperFreq.Location = new System.Drawing.Point(13, 22);
      labelUpperFreq.Name = "labelUpperFreq";
      labelUpperFreq.Size = new System.Drawing.Size(97, 13);
      labelUpperFreq.TabIndex = 0;
      labelUpperFreq.Text = "Макс. частота, Гц";
      // 
      // labelNumAverages
      // 
      labelNumAverages.AutoSize = true;
      labelNumAverages.Location = new System.Drawing.Point(41, 72);
      labelNumAverages.Name = "labelNumAverages";
      labelNumAverages.Size = new System.Drawing.Size(69, 13);
      labelNumAverages.TabIndex = 6;
      labelNumAverages.Text = "Усреднений";
      // 
      // labelLength
      // 
      labelLength.AutoSize = true;
      labelLength.Location = new System.Drawing.Point(26, 47);
      labelLength.Name = "labelLength";
      labelLength.Size = new System.Drawing.Size(84, 13);
      labelLength.TabIndex = 3;
      labelLength.Text = "Длина спектра";
      // 
      // cbFreq
      // 
      this.cbFreq.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbFreq.DropDownWidth = 70;
      this.cbFreq.FormatString = "N0";
      this.cbFreq.FormattingEnabled = true;
      this.cbFreq.Location = new System.Drawing.Point(207, 19);
      this.cbFreq.Name = "cbFreq";
      this.cbFreq.Size = new System.Drawing.Size(17, 21);
      this.cbFreq.TabIndex = 2;
      // 
      // cbLength
      // 
      this.cbLength.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbLength.DropDownWidth = 70;
      this.cbLength.FormatString = "N0";
      this.cbLength.FormattingEnabled = true;
      this.cbLength.Location = new System.Drawing.Point(207, 44);
      this.cbLength.Name = "cbLength";
      this.cbLength.Size = new System.Drawing.Size(17, 21);
      this.cbLength.TabIndex = 5;
      // 
      // cbNumAverages
      // 
      this.cbNumAverages.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbNumAverages.DropDownWidth = 70;
      this.cbNumAverages.FormatString = "N0";
      this.cbNumAverages.FormattingEnabled = true;
      this.cbNumAverages.Location = new System.Drawing.Point(207, 69);
      this.cbNumAverages.Name = "cbNumAverages";
      this.cbNumAverages.Size = new System.Drawing.Size(17, 21);
      this.cbNumAverages.TabIndex = 8;
      // 
      // gbAllows
      // 
      gbAllows.Controls.Add(this.labelBandFilterOrder);
      gbAllows.Controls.Add(this.numBandFilterOrder);
      gbAllows.Controls.Add(this.chbCenter);
      gbAllows.Controls.Add(this.labelFilterOrder);
      gbAllows.Controls.Add(this.chbDecimate);
      gbAllows.Controls.Add(this.chbHannWindow);
      gbAllows.Controls.Add(this.chbLowFilter);
      gbAllows.Controls.Add(this.numOrder);
      gbAllows.Controls.Add(this.chbZeroFill);
      gbAllows.Location = new System.Drawing.Point(6, 3);
      gbAllows.Name = "gbAllows";
      gbAllows.Size = new System.Drawing.Size(250, 177);
      gbAllows.TabIndex = 0;
      gbAllows.TabStop = false;
      gbAllows.Text = "Общие";
      // 
      // labelBandFilterOrder
      // 
      this.labelBandFilterOrder.AutoSize = true;
      this.labelBandFilterOrder.Location = new System.Drawing.Point(13, 39);
      this.labelBandFilterOrder.Name = "labelBandFilterOrder";
      this.labelBandFilterOrder.Size = new System.Drawing.Size(162, 13);
      this.labelBandFilterOrder.TabIndex = 1;
      this.labelBandFilterOrder.Text = "Порядок полосового фильтра:";
      // 
      // numBandFilterOrder
      // 
      this.numBandFilterOrder.Location = new System.Drawing.Point(179, 37);
      this.numBandFilterOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numBandFilterOrder.Name = "numBandFilterOrder";
      this.numBandFilterOrder.Size = new System.Drawing.Size(66, 20);
      this.numBandFilterOrder.TabIndex = 2;
      this.numBandFilterOrder.Value = new decimal(new int[] {
            6,
            0,
            0,
            0});
      // 
      // chbCenter
      // 
      this.chbCenter.AutoSize = true;
      this.chbCenter.Location = new System.Drawing.Point(6, 18);
      this.chbCenter.Name = "chbCenter";
      this.chbCenter.Size = new System.Drawing.Size(163, 17);
      this.chbCenter.TabIndex = 0;
      this.chbCenter.Text = "Применять центрирование";
      this.chbCenter.UseVisualStyleBackColor = true;
      // 
      // labelFilterOrder
      // 
      this.labelFilterOrder.AutoSize = true;
      this.labelFilterOrder.Location = new System.Drawing.Point(69, 82);
      this.labelFilterOrder.Name = "labelFilterOrder";
      this.labelFilterOrder.Size = new System.Drawing.Size(100, 13);
      this.labelFilterOrder.TabIndex = 4;
      this.labelFilterOrder.Text = "Порядок фильтра:";
      // 
      // chbDecimate
      // 
      this.chbDecimate.AutoSize = true;
      this.chbDecimate.Location = new System.Drawing.Point(6, 106);
      this.chbDecimate.Name = "chbDecimate";
      this.chbDecimate.Size = new System.Drawing.Size(144, 17);
      this.chbDecimate.TabIndex = 6;
      this.chbDecimate.Text = "Применять децимацию";
      this.chbDecimate.UseVisualStyleBackColor = true;
      // 
      // chbHannWindow
      // 
      this.chbHannWindow.AutoSize = true;
      this.chbHannWindow.Location = new System.Drawing.Point(6, 152);
      this.chbHannWindow.Name = "chbHannWindow";
      this.chbHannWindow.Size = new System.Drawing.Size(146, 17);
      this.chbHannWindow.TabIndex = 8;
      this.chbHannWindow.Text = "Применять Окно Ханна";
      this.chbHannWindow.UseVisualStyleBackColor = true;
      // 
      // chbLowFilter
      // 
      this.chbLowFilter.AutoSize = true;
      this.chbLowFilter.Location = new System.Drawing.Point(6, 62);
      this.chbLowFilter.Name = "chbLowFilter";
      this.chbLowFilter.Size = new System.Drawing.Size(199, 17);
      this.chbLowFilter.TabIndex = 3;
      this.chbLowFilter.Text = "Применять фильтр нижних частот";
      this.chbLowFilter.UseVisualStyleBackColor = true;
      // 
      // numOrder
      // 
      this.numOrder.Location = new System.Drawing.Point(179, 80);
      this.numOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numOrder.Name = "numOrder";
      this.numOrder.Size = new System.Drawing.Size(66, 20);
      this.numOrder.TabIndex = 5;
      this.numOrder.Value = new decimal(new int[] {
            6,
            0,
            0,
            0});
      // 
      // chbZeroFill
      // 
      this.chbZeroFill.AutoSize = true;
      this.chbZeroFill.Location = new System.Drawing.Point(6, 129);
      this.chbZeroFill.Name = "chbZeroFill";
      this.chbZeroFill.Size = new System.Drawing.Size(198, 17);
      this.chbZeroFill.TabIndex = 7;
      this.chbZeroFill.Text = "Применять дозаполнение нулями";
      this.chbZeroFill.UseVisualStyleBackColor = true;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 311);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 311);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // RoundedSpectrDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 349);
      this.Controls.Add(gbAllows);
      this.Controls.Add(gbSettings);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.MaximizeBox = false;
      this.Name = "RoundedSpectrDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет спектра огибающей";
      this.Load += new System.EventHandler(this.RoundedSpectrDlg_Load);
      gbSettings.ResumeLayout(false);
      gbSettings.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numBandPassFreq)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numNumAverages)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).EndInit();
      gbAllows.ResumeLayout(false);
      gbAllows.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numBandFilterOrder)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).EndInit();
      this.ResumeLayout(false);

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.ComboBox cbFreq;
    private System.Windows.Forms.ComboBox cbLength;
    private System.Windows.Forms.ComboBox cbNumAverages;
    private System.Windows.Forms.ComboBox cbBandPassFreq;
    private System.Windows.Forms.NumericUpDown numNumAverages;
    private System.Windows.Forms.NumericUpDown numLength;
    private System.Windows.Forms.NumericUpDown numFreq;
    private System.Windows.Forms.CheckBox chbDecimate;
    private System.Windows.Forms.CheckBox chbHannWindow;
    private System.Windows.Forms.CheckBox chbLowFilter;
    private System.Windows.Forms.NumericUpDown numOrder;
    private System.Windows.Forms.CheckBox chbZeroFill;
    private System.Windows.Forms.NumericUpDown numBandPassFreq;
    private System.Windows.Forms.CheckBox chbCenter;
    private System.Windows.Forms.NumericUpDown numBandFilterOrder;
    private System.Windows.Forms.Label labelBandFilterOrder;
    private System.Windows.Forms.Label labelFilterOrder;

  }
}